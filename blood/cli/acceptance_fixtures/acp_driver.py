#!/usr/bin/env python3
"""ACP stdio driver for fx acceptance tests.

Usage: acp_driver.py RESULT_JSON FX_BIN FX_HOME WORKSPACE

Spawns `FX_BIN acp` over stdio and exercises initialize, session/new,
session/list, a fast prompt stream, session/cancel of a slow stream, mid-turn
prompt rejection, steer queueing and drop on cancel, and session
archive/unarchive/delete. Writes {"ok": bool, "results": [{name, ok, detail}],
"observed": {...}} to RESULT_JSON. Exits 0 when the driver itself completed.
"""
import json
import os
import select
import subprocess
import sys
import time

RESULT = sys.argv[1]
FX = sys.argv[2]
HOME = sys.argv[3]
WS = sys.argv[4]

results = []
observed = {}


def check(name, ok, detail=""):
    results.append({"name": name, "ok": bool(ok), "detail": str(detail)[:300]})


env = dict(os.environ)
env["FX_HOME"] = HOME
env["HOME"] = HOME
env["FX_SOUND"] = "0"
env.setdefault("AI_GATEWAY_API_KEY", "k")
env.setdefault("PATH", "/usr/bin:/bin")

proc = subprocess.Popen([FX, "acp"], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                        stderr=subprocess.PIPE, cwd=WS, env=env)
buf = b""


def send(obj):
    proc.stdin.write((json.dumps(obj) + "\n").encode())
    proc.stdin.flush()


def read_for(seconds, until=None):
    """Read parsed JSON messages for up to `seconds`. Returns [(t, msg)].

    `until`, when given, is a predicate over the parsed messages read so far;
    it lets the driver finish promptly once the awaited response arrives
    instead of burning its whole timeout window on every request.
    """
    global buf
    out = []
    end = time.time() + seconds
    while True:
        if until is not None and until(out):
            break
        remain = end - time.time()
        if remain <= 0:
            break
        r, _, _ = select.select([proc.stdout], [], [], min(remain, 0.05))
        if not r:
            if proc.poll() is not None:
                break
            continue
        chunk = os.read(proc.stdout.fileno(), 65536)
        if not chunk:
            break
        buf += chunk
        while b"\n" in buf:
            line, buf = buf.split(b"\n", 1)
            line = line.strip()
            if not line:
                continue
            try:
                out.append((time.time(), json.loads(line)))
            except Exception:
                out.append((time.time(), {"raw": line.decode(errors="replace")}))
        if until is not None and until(out):
            break
    return out


def by_id(msgs, rid):
    for t, m in msgs:
        if isinstance(m, dict) and m.get("id") == rid:
            return m
    return None


def updates(msgs, kind=None):
    out = []
    for _, m in msgs:
        if isinstance(m, dict) and m.get("method") == "session/update":
            upd = m.get("params", {}).get("update", {})
            if kind is None or upd.get("sessionUpdate") == kind:
                out.append(upd)
    return out


def chunk_text(upds):
    parts = []
    for u in upds:
        c = u.get("content", {})
        if isinstance(c, dict) and isinstance(c.get("text"), str):
            parts.append(c["text"])
        elif isinstance(c, str):
            parts.append(c)
    return "".join(parts)


try:
    # 1. initialize
    send({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": 1}})
    msg = by_id(read_for(4, lambda ms: by_id(ms, 1) is not None), 1)
    res = (msg or {}).get("result", {}) if msg else {}
    caps = res.get("agentCapabilities", {}) if isinstance(res, dict) else {}
    observed["initialize"] = res
    check("initialize.ok", bool(msg) and "result" in (msg or {}), json.dumps(msg)[:200] if msg else "no response")
    check("initialize.protocolVersion", res.get("protocolVersion") == 1, res.get("protocolVersion"))
    check("initialize.loadSession", caps.get("loadSession") is True, caps.get("loadSession"))
    mc = caps.get("mcpCapabilities", {}) if isinstance(caps, dict) else {}
    check("initialize.mcpCapabilities", mc.get("sse") is False and mc.get("http") is True and mc.get("acp") is False, mc)
    pc = caps.get("promptCapabilities", {}) if isinstance(caps, dict) else {}
    check("initialize.promptCapabilities", pc.get("image") is True and pc.get("audio") is False and pc.get("embeddedContext") is True, pc)
    sc = caps.get("sessionCapabilities", {}) if isinstance(caps, dict) else {}
    check("initialize.sessionCapabilities", isinstance(sc, dict) and "list" in sc and "resume" in sc and "close" in sc, json.dumps(sc))
    meta = caps.get("_meta", {}) if isinstance(caps, dict) else {}
    check("initialize.steeringMeta", isinstance(meta, dict) and isinstance(meta.get("fx"), dict) and meta["fx"].get("steering") is True, meta)
    check("initialize.authMethods", isinstance(res.get("authMethods"), list), res.get("authMethods"))
    check("initialize.agentInfo", isinstance(res.get("agentInfo"), dict) and res["agentInfo"].get("name") == "fx", res.get("agentInfo"))

    # 2. session/new
    send({"jsonrpc": "2.0", "id": 2, "method": "session/new", "params": {"cwd": WS, "mcpServers": []}})
    msg = by_id(read_for(4, lambda ms: by_id(ms, 2) is not None), 2)
    new_res = (msg or {}).get("result", {}) if msg else {}
    sid = new_res.get("sessionId", "") if isinstance(new_res, dict) else ""
    observed["session_new_keys"] = sorted(list(new_res.keys())) if isinstance(new_res, dict) else []
    check("session.new", bool(sid), sid)

    # 3. fast prompt streaming
    send({"jsonrpc": "2.0", "id": 3, "method": "session/prompt",
          "params": {"sessionId": sid, "prompt": [{"type": "text", "text": "hello acp"}]}})
    msgs = read_for(8, lambda ms: by_id(ms, 3) is not None)
    m3 = by_id(msgs, 3)
    r3 = (m3 or {}).get("result", {}) if m3 else {}
    chunks = updates(msgs, "agent_message_chunk")
    observed["fast_chunks"] = len(chunks)
    observed["fast_text"] = chunk_text(chunks)
    observed["fast_result"] = r3
    check("prompt.fast.stopReason", isinstance(r3, dict) and r3.get("stopReason") == "end_turn", r3.get("stopReason") if isinstance(r3, dict) else r3)
    check("prompt.fast.chunks", len(chunks) >= 1 and "ACP hello" in chunk_text(chunks), chunk_text(chunks)[:120])
    usage = r3.get("usage", {}) if isinstance(r3, dict) else {}
    check("prompt.fast.usage", isinstance(usage, dict) and "inputTokens" in usage and "outputTokens" in usage and "totalTokens" in usage and "input_tokens" not in usage, usage)

    # 4. session/list
    send({"jsonrpc": "2.0", "id": 40, "method": "session/list", "params": {"cwd": WS}})
    m40 = by_id(read_for(3, lambda ms: by_id(ms, 40) is not None), 40)
    lst = (m40 or {}).get("result", {}) if m40 else {}
    sids = [s.get("sessionId") for s in lst.get("sessions", []) if isinstance(s, dict)] if isinstance(lst, dict) else []
    check("session.list", isinstance(lst, dict) and sid in sids, sids)

    # 5. cancel a slow stream
    send({"jsonrpc": "2.0", "id": 10, "method": "session/prompt",
          "params": {"sessionId": sid, "prompt": [{"type": "text", "text": "SLOW_STREAM cancel please"}]}})
    got = []
    deadline = time.time() + 4
    while time.time() < deadline and len(updates(got, "agent_message_chunk")) < 2:
        got += read_for(0.2)
    check("cancel.stream_started", len(updates(got, "agent_message_chunk")) >= 2, len(updates(got, "agent_message_chunk")))
    t_cancel = time.time()
    send({"jsonrpc": "2.0", "id": 11, "method": "session/cancel", "params": {"sessionId": sid}})
    after = read_for(2.2, lambda ms: by_id(ms, 10) is not None and by_id(ms, 11) is not None)
    m10 = by_id(got + after, 10)
    m11 = by_id(got + after, 11)
    r10 = (m10 or {}).get("result", {}) if m10 else {}
    check("cancel.request_null", m11 is not None and m11.get("result", "x") is None, m11)
    check("cancel.stopReason", isinstance(r10, dict) and r10.get("stopReason") == "cancelled", r10)
    dt = time.time() - t_cancel
    check("cancel.prompt_within_2s", m10 is not None and dt < 2.0, round(dt, 2))
    late = read_for(0.25)
    check("cancel.no_late_chunks", len(updates(late, "agent_message_chunk")) == 0, len(updates(late, "agent_message_chunk")))

    # 6. mid-turn rejection + steer queue + drop on cancel
    send({"jsonrpc": "2.0", "id": 20, "method": "session/prompt",
          "params": {"sessionId": sid, "prompt": [{"type": "text", "text": "SLOW_STREAM midturn"}]}})
    read_for(0.6)
    send({"jsonrpc": "2.0", "id": 21, "method": "session/prompt",
          "params": {"sessionId": sid, "prompt": [{"type": "text", "text": "second prompt no steer"}]}})
    pre = read_for(0.6, lambda ms: by_id(ms, 21) is not None)
    m21 = by_id(pre, 21)
    err = (m21 or {}).get("error", {}) if m21 else {}
    check("midturn.rejected", isinstance(err, dict) and err.get("code") == -32600 and err.get("message") == "Prompt already in progress", err)
    send({"jsonrpc": "2.0", "id": 22, "method": "session/prompt",
          "params": {"sessionId": sid, "prompt": [{"type": "text", "text": "steer this"}],
                     "_meta": {"fx": {"steer": True}}}})
    steer_early = read_for(0.7, lambda ms: by_id(ms, 22) is not None)
    check("steer.deferred", by_id(steer_early, 22) is None, by_id(steer_early, 22))
    send({"jsonrpc": "2.0", "id": 23, "method": "session/cancel", "params": {"sessionId": sid}})
    after2 = read_for(2.5, lambda ms: by_id(ms, 20) is not None and by_id(ms, 22) is not None)
    m20 = by_id(after2, 20)
    m22 = by_id(after2, 22)
    r22 = (m22 or {}).get("result", {}) if m22 else {}
    smeta = r22.get("_meta", {}).get("fx", {}) if isinstance(r22, dict) else {}
    check("steer.dropped", isinstance(r22, dict) and r22.get("stopReason") == "cancelled" and smeta.get("steering") == "dropped", r22)
    r20 = (m20 or {}).get("result", {}) if m20 else {}
    check("midturn.turn_cancelled", isinstance(r20, dict) and r20.get("stopReason") == "cancelled", r20)

    # 7. archive / unarchive / delete
    send({"jsonrpc": "2.0", "id": 30, "method": "session/archive", "params": {"sessionId": sid}})
    m30 = by_id(read_for(3, lambda ms: by_id(ms, 30) is not None), 30)
    check("session.archive", m30 is not None and isinstance(m30.get("result"), dict), m30)
    send({"jsonrpc": "2.0", "id": 31, "method": "session/list", "params": {"archived": "only"}})
    m31 = by_id(read_for(3, lambda ms: by_id(ms, 31) is not None), 31)
    only_ids = [s.get("sessionId") for s in (m31 or {}).get("result", {}).get("sessions", []) if isinstance(s, dict)] if m31 else []
    check("session.list_archived_only", sid in only_ids, only_ids)
    send({"jsonrpc": "2.0", "id": 32, "method": "session/list", "params": {"cwd": WS}})
    m32 = by_id(read_for(3, lambda ms: by_id(ms, 32) is not None), 32)
    default_ids = [s.get("sessionId") for s in (m32 or {}).get("result", {}).get("sessions", []) if isinstance(s, dict)] if m32 else []
    check("session.list_hides_archived", sid not in default_ids, default_ids)
    send({"jsonrpc": "2.0", "id": 33, "method": "session/unarchive", "params": {"sessionId": sid}})
    m33 = by_id(read_for(3, lambda ms: by_id(ms, 33) is not None), 33)
    check("session.unarchive", m33 is not None and isinstance(m33.get("result"), dict), m33)
    send({"jsonrpc": "2.0", "id": 34, "method": "session/delete", "params": {"sessionId": sid}})
    m34 = by_id(read_for(3, lambda ms: by_id(ms, 34) is not None), 34)
    check("session.delete", m34 is not None and isinstance(m34.get("result"), dict), m34)

    try:
        proc.stdin.close()
    except Exception:
        pass
    try:
        proc.wait(timeout=4)
        check("process.exit_on_eof", True, proc.returncode)
    except subprocess.TimeoutExpired:
        proc.kill()
        check("process.exit_on_eof", False, "timeout")
except Exception as e:
    check("driver.exception", False, repr(e))
    try:
        proc.kill()
    except Exception:
        pass


out = {"ok": all(r["ok"] for r in results), "results": results, "observed": observed}
try:
    with open(RESULT, "w") as f:
        json.dump(out, f)
except Exception:
    pass
sys.exit(0)
