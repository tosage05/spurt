"""Linux / Python 3.11+. Run with a Spurt binary and optionally Pi 1.12.0.

    python3 tools/test_interactive.py ./spurt [path/to/pi]

The fixture has no external dependencies. The HTTP server withholds the rest of
each response until the PTY shows its prefix. A FIFO does the same for bash.
"""
import argparse
import contextlib
import http.server
import json
import os
import pty
import re
import select
import signal
import subprocess
import tempfile
import termios
import threading
import time
from pathlib import Path


class Provider(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        server = self.server
        server.requests.append(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
        turn = len(server.requests)
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Connection", "close")
        self.end_headers()

        def emit(delta, finish=None):
            obj = dict(id=f"chatcmpl-{turn}", object="chat.completion.chunk", created=1700000000,
                       model="test-model", choices=[dict(index=0, delta=delta, finish_reason=finish)])
            data = ("data: " + json.dumps(obj, ensure_ascii=False) + "\n\n").encode()
            # Split the UTF-8 bytes as well as the JSON record.
            if b"\xc3\xa9" in data:
                cut = data.index(b"\xc3\xa9") + 1
                self.wfile.write(data[:cut])
                data = data[cut:]
            self.wfile.write(data)

        def tool(name, args, first=True):
            call = dict(index=0, function=dict(arguments=args))
            if first:
                call.update(id=f"call_{turn}", type="function")
                call["function"]["name"] = name
            emit({"tool_calls": [call]})

        emit({"role": "assistant"})
        if turn == 1:
            emit({"content": "Caf\u00e9 live"})
            if not server.text_seen.wait(12):
                return
            tool("read", '{"path":"source_')
            if not server.args_seen.wait(12):
                return
            tool("read", 'file.txt"}', False)
            emit({}, "tool_calls")
        elif turn == 2:
            tool("bash", json.dumps({"command": "exec 3<>gate; cat early.txt; head -1 <&3; echo TOOL_DONE"}))
            emit({}, "tool_calls")
        elif turn == 3:
            tool("read", '{"path":"missing.txt"}')
            emit({}, "tool_calls")
        elif turn == 9:
            tool("write", json.dumps({"path": "out.txt", "content": "before"}))
            emit({}, "tool_calls")
        elif turn == 10:
            tool("edit", json.dumps({"path": "out.txt", "edits": [
                {"oldText": "before", "newText": "after"}
            ]}))
            emit({}, "tool_calls")
        elif turn == 12:
            self.wfile.write(b'data: {"error":{"message":"FIXTURE_ERROR"}}\n\n')
        else:
            emit({"content": f"REPLY_{turn}"})
            emit({}, "stop")
        self.wfile.write(b"data: [DONE]\n\n")


@contextlib.contextmanager
def terminal(binary, work, env, *args):
    master, slave = pty.openpty()
    termios.tcsetwinsize(slave, (48, 120))
    proc = subprocess.Popen([binary, "--offline", "--model", "local/test-model", *args],
                            cwd=work, env=env, stdin=slave, stdout=slave, stderr=slave,
                            start_new_session=True)
    os.close(slave)
    raw = bytearray()

    def expect(marker):
        deadline = time.monotonic() + 9
        while marker.encode() not in raw:
            left = deadline - time.monotonic()
            if left <= 0 or not select.select([master], [], [], left)[0]:
                break
            try:
                data = os.read(master, 65536)
            except OSError:
                break
            if not data:
                break
            raw.extend(data)
        if marker.encode() not in raw:
            clean = re.sub(rb"\x1b(?:\[[0-?]*[ -/]*[@-~]|\].*?(?:\x07|\x1b\\))", b"", raw)
            tail = " ".join(clean.decode(errors="replace").split())[-900:]
            raise AssertionError(f"missing {marker!r}, exit={proc.poll()}, output={tail!r}")

    try:
        yield expect, raw, master
        os.write(master, b"\x04")
        # Drain restoration frames so the CLI can finish saving and exit normally.
        deadline = time.monotonic() + 5
        while (left := deadline - time.monotonic()) > 0 and select.select([master], [], [], left)[0]:
            try:
                if not os.read(master, 65536):
                    break
            except OSError:
                break
        assert proc.wait(timeout=2) == 0
    finally:
        if proc.poll() is None:
            os.killpg(proc.pid, signal.SIGKILL)
        proc.wait()
        os.close(master)


def exercise(binary, reopen, home, server):
    work = home / "work"
    work.mkdir()
    agent = home / ".pi" / "agent"
    agent.mkdir(parents=True)
    env = dict(HOME=str(home), PWD=str(work), PATH=os.environ["PATH"], TMPDIR=str(home),
               PI_CODING_AGENT_DIR=str(agent), PI_OFFLINE="1", PI_SKIP_VERSION_CHECK="1",
               PI_SKIP_TELEMETRY="1", TERM="xterm-256color", LANG="C.UTF-8", NO_COLOR="1")
    model = dict(id="test-model", name="Test Model", reasoning=False, input=["text"],
                 contextWindow=65536, maxTokens=2048,
                 cost=dict(input=0, output=0, cacheRead=0, cacheWrite=0))
    provider = dict(api="openai-completions", baseUrl=f"http://127.0.0.1:{server.server_port}/v1",
                    apiKey="fixture-only", models=[model])
    (agent / "models.json").write_text(json.dumps({"providers": {"local": provider}}))
    (agent / "settings.json").write_text(json.dumps(dict(defaultProvider="local",
                                                        defaultModel="test-model")))
    (work / "source_file.txt").write_text("READ_PAYLOAD\n")
    (work / "early.txt").write_text("LIVE_SHELL\n")
    os.mkfifo(work / "gate")
    path = work / "saved.jsonl"
    with terminal(binary, work, env, "--session", path, "FIRST_PROMPT") as (expect, raw, fd):
        expect("Caf\u00e9 live")
        server.text_seen.set()
        expect("source_")
        assert len(server.requests) == 1
        server.args_seen.set()
        expect("LIVE_SHELL")
        assert len(server.requests) == 2
        assert b"READ_PAYLOAD" not in raw, "read contents should be collapsed"
        with os.fdopen(os.open(work / "gate", os.O_RDWR), "w") as gate:
            gate.write("GATE_OPEN\n")
        expect("REPLY_4")
        assert b"missing.txt" in raw
        assert b"fixture-only" not in raw and b"\xef\xbf\xbd" not in raw
        os.write(fd, b"\x0f")
        expect("READ_PAYLOAD")
        os.write(fd, b"SECOND_PROMPT")
        expect("SECOND_PROMPT")
        os.write(fd, b"\r")
        expect("REPLY_5")
        assert len(server.requests) == 5
    history = server.requests[4]["messages"]
    assert [m["role"] for m in history] == [
        "system", "user", "assistant", "tool", "assistant", "tool",
        "assistant", "tool", "assistant", "user",
    ], history
    assert "READ_PAYLOAD" in str(history[3])
    assert "LIVE_SHELL" in str(history[5]) and "GATE_OPEN" in str(history[5])
    assert str(history[5]).count("LIVE_SHELL") == 1
    assert "missing.txt" in str(history[7])
    entries = [json.loads(line) for line in path.read_text().splitlines()]
    assert [x["message"]["role"] for x in entries if x["type"] == "message"] == [
        "system", "user", "assistant", "toolResult", "assistant", "toolResult",
        "assistant", "toolResult", "assistant", "user", "assistant",
    ]
    for prev, cur in zip(entries[1:], entries[2:]):
        assert cur["parentId"] == prev["id"]
    with terminal(reopen, work, env, "--session", path, "RESUME_PROMPT") as (expect, _, _):
        expect("REPLY_6")
    resumed = str(server.requests[5]["messages"])
    for item in ("FIRST_PROMPT", "SECOND_PROMPT", "READ_PAYLOAD", "REPLY_5", "RESUME_PROMPT"):
        assert resumed.count(item) == 1, item
    before = set(home.rglob("*.jsonl"))
    with terminal(binary, work, env, "--no-session", "--no-tools") as (expect, _, fd):
        expect("test-model")
        # Pi draws its footer before it enables input. Wait for the startup redraws to settle.
        while select.select([fd], [], [], 0.65)[0]:
            if not os.read(fd, 65536):
                raise AssertionError("terminal closed during startup")
        for i, prompt in enumerate(("NO_TOOLS", "/unknown QUESTION"), 7):
            os.write(fd, prompt.encode())
            expect(prompt)
            os.write(fd, b"\r")
            expect(f"REPLY_{i}")
    assert before == set(home.rglob("*.jsonl"))
    assert len(server.requests) == 8 and not any(r.get("tools") for r in server.requests[6:])
    assert "REPLY_7" in str(server.requests[-1]["messages"])
    for cache in agent.glob(".tty-*.json"):
        assert b"NO_TOOLS" not in cache.read_bytes(), cache

    with terminal(binary, work, env, "--no-session", "CHANGE_FILE") as (expect, raw, fd):
        expect("REPLY_11")
        assert (work / "out.txt").read_text() == "after"
        assert b"out.txt" in raw and b"after" in raw
        os.write(fd, b"PROVIDER_FAILURE")
        expect("PROVIDER_FAILURE")
        os.write(fd, b"\r")
        expect("FIXTURE_ERROR")
        os.write(fd, b"TRY_AGAIN")
        expect("TRY_AGAIN")
        os.write(fd, b"\r")
        expect("REPLY_13")
        os.write(fd, b"/new")
        expect("/new")
        os.write(fd, b"\r")
        while select.select([fd], [], [], 0.45)[0]:
            if not os.read(fd, 65536):
                raise AssertionError("terminal closed during /new")
        os.write(fd, b"FRESH_PROMPT")
        expect("FRESH_PROMPT")
        os.write(fd, b"\r")
        expect("REPLY_14")
    assert before == set(home.rglob("*.jsonl"))
    assert len(server.requests) == 14
    fresh = server.requests[-1]["messages"]
    assert [m["role"] for m in fresh] == ["system", "user"]
    assert "FRESH_PROMPT" in str(fresh[-1])


def run(binary, reopen):
    print(f"Testing {binary}, reopening with {reopen}", flush=True)
    with tempfile.TemporaryDirectory() as tmp, http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), Provider
    ) as server:
        server.requests = []
        server.text_seen = threading.Event()
        server.args_seen = threading.Event()
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            exercise(binary, reopen, Path(tmp), server)
        finally:
            server.text_seen.set()
            server.args_seen.set()
            server.shutdown()
    print("Interactive checks passed", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("pi", nargs="?", type=Path)
    args = parser.parse_args()
    if args.pi:
        run(args.pi.resolve(), args.pi.resolve())
    run(args.binary.resolve(), (args.pi or args.binary).resolve())
