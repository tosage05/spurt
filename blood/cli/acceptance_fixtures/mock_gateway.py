#!/usr/bin/env python3
"""Scriptable loopback mock model gateway for fx acceptance tests.

Usage: mock_gateway.py PORT_FILE LOG_FILE SCENARIO_FILE

Binds 127.0.0.1:0 and writes the chosen port to PORT_FILE. Every request is
appended to LOG_FILE as one JSON object per line:
  {"method": ..., "path": ..., "headers": {lower name: value}, "body": "..."}

SCENARIO_FILE is re-read on every request. Shape:
{
  "steps": [step, ...],          # consumed in order, one per model request
  "review_steps": [step, ...],   # requests whose body mentions "security reviewer"
  "slow": {"chunks": 12, "interval_ms": 500, "first": "first", "tick": "tick"},
  "default": {"text": "Hello from mock"},
  "manifest": {"version": "0.0.22", "url": "http://example.invalid/fx", "sha256": "aa"},
  "teams": [{"slug": "team-alpha"}, {"slug": "team-beta"}],
  "usage_report": {...},
  "models": {"data": [{"id": "mock/model", "type": "language", "name": "Mock Model"}]}
}

A step is one of:
  {"text": "answer"}                          plain text answer
  {"chunks": ["Hel", "lo"], "finish": "stop"} chunked text answer
  {"tool": {"id": "c1", "name": "write_file", "args": {...}}}
  {"tools": [{"id": "c1", "name": ..., "args": {...}}, ...]}
  {"review": {"decision": "clear", "rationale": "safe"}}
  {"status": 500, "body": "{\"error\":\"boom\"}"}  HTTP error
Protocols are chosen by request path:
  /chat/completions -> OpenAI chat completions SSE
  /responses        -> OpenAI responses SSE
  /messages         -> Anthropic messages SSE
  interactions      -> Gemini interactions SSE
  anything else     -> AI Gateway language-model v4 SSE
"""
import http.server
import json
import os
import sys
import threading
import time
from urllib.parse import urlparse

PORT_FILE, LOG_FILE, SCENARIO_FILE = sys.argv[1], sys.argv[2], sys.argv[3]
LOCK = threading.Lock()
COUNTER = {"steps": 0, "review": 0, "child": 0}
LAST_SCENARIO = {"raw": None}

GATEWAY_TEXT = "Hello from mock"


def read_scenario():
    try:
        with open(SCENARIO_FILE) as f:
            txt = f.read().strip()
    except Exception:
        return {}
    with LOCK:
        if LAST_SCENARIO["raw"] != txt:
            LAST_SCENARIO["raw"] = txt
            COUNTER["steps"] = 0
            COUNTER["review"] = 0
            COUNTER["child"] = 0
    try:
        return json.loads(txt) if txt else {}
    except Exception:
        return {}


def log_request(method, path, headers, body):
    rec = {
        "method": method,
        "path": path,
        "headers": {k.lower(): v for k, v in headers.items()},
        "body": body,
    }
    with LOCK:
        with open(LOG_FILE, "a") as f:
            f.write(json.dumps(rec) + "\n")


def protocol_for(path):
    if path.endswith("/chat/completions"):
        return "chat"
    if path.endswith("/responses"):
        return "responses"
    if path.endswith("/messages"):
        return "anthropic"
    if "interactions" in path:
        return "gemini"
    return "gateway"


def extract_last_user_text(body, kind):
    try:
        req = json.loads(body)
    except Exception:
        return ""
    texts = []

    def push_content(c):
        if isinstance(c, str):
            texts.append(c)
        elif isinstance(c, list):
            for p in c:
                if isinstance(p, dict) and isinstance(p.get("text"), str):
                    texts.append(p["text"])
                elif isinstance(p, dict) and isinstance(p.get("content"), str):
                    texts.append(p["content"])

    if kind == "gateway":
        for m in req.get("prompt", []) or []:
            if isinstance(m, dict) and m.get("role") == "user":
                push_content(m.get("content", ""))
    elif kind in ("chat", "anthropic"):
        for m in req.get("messages", []) or []:
            if isinstance(m, dict) and m.get("role") == "user":
                push_content(m.get("content", ""))
    elif kind == "responses":
        for item in req.get("input", []) or []:
            if isinstance(item, dict) and item.get("role") == "user":
                push_content(item.get("content", ""))
    else:
        for item in req.get("input", []) or []:
            if isinstance(item, dict) and (item.get("role") == "user" or item.get("type") == "user_input"):
                push_content(item.get("content", item.get("text", "")))
    return texts[-1] if texts else ""


def pick_step(scenario, review, child=False):
    key = "review" if review else ("child" if child else "steps")
    with LOCK:
        idx = COUNTER[key]
        seq = scenario.get({"review": "review_steps", "child": "child_steps"}.get(key, "steps")) or []
        if idx < len(seq):
            COUNTER[key] = idx + 1
            return seq[idx]
    if review:
        return scenario.get("review_default", {"review": {"decision": "clear", "rationale": "safe action"}})
    if child:
        return scenario.get("child_default", {"text": "child result"})
    return scenario.get("default", {"text": GATEWAY_TEXT})


def review_step_to_tool(step):
    """Reviewer requests force a `permission_decision` tool call."""
    verdict = step.get("review", step)
    if isinstance(verdict, dict) and "decision" in verdict:
        return {"tool": {"id": "review_call", "name": "permission_decision", "args": verdict}}
    return step


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def send_json(self, status, obj):
        data = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def emit_lines(self, lines, slow):
        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "close")
            self.end_headers()
        except Exception:
            return
        interval = float(slow.get("interval_ms", 500)) / 1000.0 if slow else 0.0
        tick = slow.get("tick", "tick") if slow else ""
        for line in lines:
            try:
                self.wfile.write(line)
                self.wfile.flush()
            except Exception:
                break
            if slow and interval > 0 and tick and tick.encode() in line and b"text-delta" in line:
                time.sleep(interval)
        self.close_connection = True

    def do_GET(self):
        log_request("GET", self.path, self.headers, "")
        path = urlparse(self.path).path
        scenario = read_scenario()
        if path.endswith("/models"):
            return self.send_json(200, scenario.get("models", {"data": [
                {"id": "mock/model", "type": "language", "name": "Mock Model"},
            ]}))
        if path == "/v2/teams":
            return self.send_json(200, {"teams": scenario.get("teams", [])})
        if path.endswith("/credits"):
            return self.send_json(200, {"balance": "18.50", "token_pass": {
                "granted": "20.00", "remaining": "18.50"}})
        if path.endswith("/report") or path.endswith("/usage"):
            return self.send_json(200, scenario.get("usage_report", {"results": []}))
        if path == "/manifest.json":
            return self.send_json(200, scenario.get("manifest", {
                "version": "0.0.21", "url": "", "sha256": ""}))
        if path == "/health":
            return self.send_json(200, {"ok": True})
        return self.send_json(404, {"error": "not found"})

    def do_POST(self):
        n = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(n).decode("utf-8", "replace") if n else ""
        log_request("POST", self.path, self.headers, raw)
        path = urlparse(self.path).path
        scenario = read_scenario()
        # Upstream default gateway reviewer sends the <permission_review>
        # prompt with the `permission_decision` tool; the TypeSafe JEV route
        # says "You are the security reviewer". Accept both.
        review = ("security reviewer" in raw) or ("permission_decision" in raw) or ("<permission_review>" in raw)
        kind = protocol_for(path)
        user_text = extract_last_user_text(raw, kind)
        child_match = scenario.get("child_match", "")
        child = bool(child_match) and isinstance(child_match, str) and child_match in user_text
        step = pick_step(scenario, review, child)
        if review:
            step = review_step_to_tool(step)
        status = int(step.get("status", 200) or 200)
        if status != 200:
            data = step.get("body", "{\"error\": \"mock failure\"}")
            if not isinstance(data, str):
                data = json.dumps(data)
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data.encode("utf-8"))))
            self.end_headers()
            self.wfile.write(data.encode("utf-8"))
            return
        slow = scenario.get("slow") if (not review and "SLOW_STREAM" in user_text) else None
        text = step.get("text", "")
        chunks = step.get("chunks", None)
        finish = step.get("finish", "stop")
        usage = step.get("usage", {"in": 10, "out": 4})
        tools = []
        if "tool" in step and isinstance(step["tool"], dict):
            tools = [step["tool"]]
        elif "tools" in step and isinstance(step["tools"], list):
            tools = step["tools"]
        if any(isinstance(t, dict) and t.get("from_handle") for t in tools):
            import re as _re
            # `raw` is a JSON string, so embedded quotes are escaped (`\"`).
            found = _re.findall(r'handle=\\?"([^"\\]+)', raw)
            last_handle = found[-1] if found else ""
            fixed = []
            for t in tools:
                if isinstance(t, dict) and t.get("from_handle"):
                    a = dict(t.get("args", {}))
                    a["handle"] = last_handle
                    t = {"id": t.get("id", "call_1"), "name": t.get("name", "read_tool_result"), "args": a}
                fixed.append(t)
            tools = fixed
        if "review" in step and isinstance(step["review"], dict):
            text = json.dumps(step["review"])
            chunks = None
        if slow:
            finish = "stop"
            tools = []
            text = slow.get("first", "first")
            chunks = [text] + [slow.get("tick", "tick")] * int(slow.get("chunks", 12))
            usage = {"in": 5, "out": 2}
        if chunks is None:
            chunks = [text] if text else []
        delay_ms = int(step.get("delay_ms", 0) or 0)
        work = (kind, chunks, tools, finish, usage, delay_ms, slow)
        if kind == "gateway":
            self.stream_gateway(work)
        elif kind == "chat":
            self.stream_chat(work)
        elif kind == "anthropic":
            self.stream_anthropic(work)
        elif kind == "responses":
            self.stream_responses(work)
        else:
            self.stream_gemini(work)

    def stream_gateway(self, work):
        kind, chunks, tools, finish, usage, delay_ms, slow = work
        if delay_ms:
            time.sleep(delay_ms / 1000.0)
        evs = []
        if chunks or not tools:
            evs.append({"type": "text-start", "id": "t1"})
            for c in chunks:
                evs.append({"type": "text-delta", "id": "t1", "delta": c})
        for t in tools:
            evs.append({"type": "tool-call", "toolCallId": t.get("id", "call_1"),
                        "toolName": t.get("name", ""), "input": t.get("args", {})})
        unified = "tool-calls" if tools else ("length" if finish == "length" else "stop")
        evs.append({"type": "finish", "finishReason": {"unified": unified},
                    "usage": {"inputTokens": usage.get("in", 10), "outputTokens": usage.get("out", 4)}})
        lines = [("data: " + json.dumps(e) + "\n\n").encode() for e in evs]
        lines.append(b"data: [DONE]\n\n")
        self.emit_lines(lines, slow)

    def stream_chat(self, work):
        kind, chunks, tools, finish, usage, delay_ms, slow = work
        if delay_ms:
            time.sleep(delay_ms / 1000.0)
        evs = []
        for i, c in enumerate(chunks):
            delta = {"content": c}
            if i == 0:
                delta["role"] = "assistant"
            evs.append({"id": "chatcmpl-mock", "object": "chat.completion.chunk", "model": "mock/model",
                        "choices": [{"index": 0, "delta": delta, "finish_reason": None}]})
        for t in tools:
            args = json.dumps(t.get("args", {}))
            evs.append({"id": "chatcmpl-mock", "object": "chat.completion.chunk", "model": "mock/model",
                        "choices": [{"index": 0, "delta": {"tool_calls": [{"index": 0, "id": t.get("id", "call_1"),
                        "type": "function", "function": {"name": t.get("name", ""), "arguments": args}}]},
                        "finish_reason": None}]})
        reason = "tool_calls" if tools else ("length" if finish == "length" else "stop")
        evs.append({"id": "chatcmpl-mock", "object": "chat.completion.chunk", "model": "mock/model",
                    "choices": [{"index": 0, "delta": {}, "finish_reason": reason}],
                    "usage": {"prompt_tokens": usage.get("in", 10), "completion_tokens": usage.get("out", 4)}})
        lines = [("data: " + json.dumps(e) + "\n\n").encode() for e in evs]
        lines.append(b"data: [DONE]\n\n")
        self.emit_lines(lines, slow)

    def stream_anthropic(self, work):
        kind, chunks, tools, finish, usage, delay_ms, slow = work
        if delay_ms:
            time.sleep(delay_ms / 1000.0)
        out = []

        def ev(name, obj):
            out.append(("event: " + name + "\ndata: " + json.dumps(obj) + "\n\n").encode())

        ev("message_start", {"type": "message_start", "message": {"id": "msg_mock", "type": "message",
            "role": "assistant", "model": "mock/model", "content": [],
            "usage": {"input_tokens": usage.get("in", 10), "output_tokens": 0}}})
        idx = 0
        if chunks:
            ev("content_block_start", {"type": "content_block_start", "index": idx,
                "content_block": {"type": "text", "text": ""}})
            for c in chunks:
                ev("content_block_delta", {"type": "content_block_delta", "index": idx,
                    "delta": {"type": "text_delta", "text": c}})
            ev("content_block_stop", {"type": "content_block_stop", "index": idx})
            idx += 1
        for t in tools:
            ev("content_block_start", {"type": "content_block_start", "index": idx,
                "content_block": {"type": "tool_use", "id": t.get("id", "toolu_1"), "name": t.get("name", ""), "input": {}}})
            ev("content_block_delta", {"type": "content_block_delta", "index": idx,
                "delta": {"type": "input_json_delta", "partial_json": json.dumps(t.get("args", {}))}})
            ev("content_block_stop", {"type": "content_block_stop", "index": idx})
            idx += 1
        stop = "tool_use" if tools else ("max_tokens" if finish == "length" else "end_turn")
        ev("message_delta", {"type": "message_delta", "delta": {"stop_reason": stop},
            "usage": {"output_tokens": usage.get("out", 4)}})
        ev("message_stop", {"type": "message_stop"})
        self.emit_lines(out, slow)

    def stream_responses(self, work):
        kind, chunks, tools, finish, usage, delay_ms, slow = work
        if delay_ms:
            time.sleep(delay_ms / 1000.0)
        evs = [{"type": "response.created", "response": {"id": "resp_mock", "status": "in_progress"}}]
        for c in chunks:
            evs.append({"type": "response.output_text.delta", "delta": c})
        if chunks:
            evs.append({"type": "response.output_item.done", "output_index": 0,
                        "item": {"type": "message", "role": "assistant", "id": "msg_1",
                                 "content": [{"type": "output_text", "text": "".join(chunks)}]}})
        for i, t in enumerate(tools):
            args = json.dumps(t.get("args", {}))
            evs.append({"type": "response.output_item.added", "output_index": i,
                        "item": {"type": "function_call", "call_id": t.get("id", "call_1"),
                                 "name": t.get("name", ""), "arguments": ""}})
            evs.append({"type": "response.function_call_arguments.delta", "output_index": i, "delta": args})
            evs.append({"type": "response.output_item.done", "output_index": i,
                        "item": {"type": "function_call", "call_id": t.get("id", "call_1"),
                                 "name": t.get("name", ""), "arguments": args}})
        evs.append({"type": "response.completed", "response": {"id": "resp_mock", "status": "completed",
                    "usage": {"input_tokens": usage.get("in", 10), "output_tokens": usage.get("out", 4)}}})
        lines = [("data: " + json.dumps(e) + "\n\n").encode() for e in evs]
        self.emit_lines(lines, slow)

    def stream_gemini(self, work):
        kind, chunks, tools, finish, usage, delay_ms, slow = work
        if delay_ms:
            time.sleep(delay_ms / 1000.0)
        evs = []
        evs.append({"event_type": "step.start", "index": 0,
                    "step": {"type": "model_output", "content": [{"type": "text", "text": ""}]}})
        for c in chunks:
            evs.append({"event_type": "step.delta", "index": 0, "delta": {"type": "text", "text": c}})
        evs.append({"event_type": "step.stop", "index": 0})
        idx = 1
        for t in tools:
            evs.append({"event_type": "step.start", "index": idx,
                        "step": {"type": "function_call", "id": t.get("id", "call_1"),
                                 "name": t.get("name", ""), "arguments": t.get("args", {})}})
            evs.append({"event_type": "step.stop", "index": idx})
            idx += 1
        evs.append({"event_type": "interaction.completed", "interaction": {
            "id": "int_mock", "status": "completed",
            "usage": {"total_input_tokens": usage.get("in", 10), "total_output_tokens": usage.get("out", 4)}}})
        lines = [("data: " + json.dumps(e) + "\n\n").encode() for e in evs]
        lines.append(b"data: [DONE]\n\n")
        self.emit_lines(lines, slow)


class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


srv = Server(("127.0.0.1", 0), Handler)
tmp_port = PORT_FILE + ".tmp"
with open(tmp_port, "w") as f:
    f.write(str(srv.server_address[1]))
os.replace(tmp_port, PORT_FILE)
srv.serve_forever()
