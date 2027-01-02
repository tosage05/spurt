"""PTY comparison with Pi 1.12.0 on Linux. Requires Python 3.11+ and pyte."""
import argparse
from collections import namedtuple
import contextlib
import http.server
import json
import os
from pathlib import Path
import pty
import re
import select
import signal
import subprocess
import tempfile
import termios
import threading
import time

import pyte


class Provider(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        s = self.server
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        s.requests.append(req["messages"])
        n = len(s.requests)
        def wait_for_abort():
            s.ready.set()
            try:
                if select.select([self.connection], [], [], 10)[0] and not self.connection.recv(1):
                    s.closed.set()
            except ConnectionResetError:
                s.closed.set()

        if n == 1 and s.case == "headers":
            return wait_for_abort()
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Connection", "close")
        self.end_headers()

        def emit(delta, stop=None):
            obj = dict(id=f"chatcmpl-{n}", object="chat.completion.chunk", created=1700000000,
                       model="test-model", choices=[dict(index=0, delta=delta, finish_reason=stop)])
            self.wfile.write(("data: " + json.dumps(obj) + "\n\n").encode())

        emit({"role": "assistant"})
        if s.case == "length" and n == 1:
            # Pi refuses the whole batch even if every argument parses successfully.
            for i in range(2):
                args = dict(path=f"probe{i}.txt", content="must not be written")
                emit(dict(tool_calls=[dict(index=i, id=f"c{i}", type="function",
                          function=dict(name="write", arguments=json.dumps(args)))]))
            emit({}, "length")
        elif s.case == "coding" and n <= 3:
            name, args = [
                ("read", {"path": f"/tmp/spurt-parity-{os.getpid()}-missing.txt"}),
                ("write", {"path": "out.txt", "content": "before"}),
                ("edit", {"path": "out.txt", "edits": [{"oldText": "before", "newText": "after"}]}),
            ][n - 1]
            emit(dict(tool_calls=[dict(index=0, id=f"c{n}", type="function",
                      function=dict(name=name, arguments=json.dumps(args)))]))
            emit({}, "tool_calls")
        elif n == 1:
            emit({"content": "Partial answer"})
            if s.case in ("abort", "restore"):
                return wait_for_abort()
            if not s.case.startswith("shell"):
                if not s.gate.wait(12):
                    return
            if s.case.startswith("error-"):
                self.wfile.write(b'data: {"error":{"message":"FIXTURE_ERROR"}}\n\n')
            elif s.case.startswith("shell") or s.case == "steer":
                name, args = ("bash", {"command": "echo $$ > leader; echo STARTED; cat gate"}) \
                    if s.case.startswith("shell") else ("read", {"path": "note.txt"})
                if s.case == "shell-quiet":
                    args["command"] = "echo $$ > leader; cat gate"
                emit(dict(tool_calls=[dict(index=0, id="c1", type="function",
                          function=dict(name=name, arguments=json.dumps(args)))]))
                emit({}, "tool_calls")
            else:
                emit({"content": " complete."})
                emit({}, "stop")
        else:
            emit({"content": f"Reply {n}"})
            emit({}, "stop")
        self.wfile.write(b"data: [DONE]\n\n")


# pyte doesn't retain SGR 2 (faint), which Pi uses throughout its system theme.
Cell = namedtuple("Cell", [*pyte.screens.Char._fields, "faint"])


class StyledScreen(pyte.Screen):
    @property
    def default_char(self):
        return Cell(*super().default_char, False)

    def select_graphic_rendition(self, *attrs):
        faint = getattr(self.cursor.attrs, "faint", False)
        # Skip color payloads, whose RGB components may also be 0, 2 or 22.
        i = 0
        while i < len(attrs):
            if attrs[i] in (38, 48) and i + 1 < len(attrs):
                i += 5 if attrs[i + 1] == 2 else 3
                continue
            if attrs[i] in (0, 2, 22):
                faint = attrs[i] == 2
            i += 1
        super().select_graphic_rendition(*attrs)
        self.cursor.attrs = Cell(*self.cursor.attrs[:len(pyte.screens.Char._fields)], faint and bool(attrs))


class Screen:
    def __init__(self, fd, cols, rows):
        self.fd = fd
        self.screen = StyledScreen(cols, rows)
        self.stream = pyte.ByteStream(self.screen)
        self.raw = bytearray()

    def read(self, timeout):
        if timeout <= 0 or not select.select([self.fd], [], [], timeout)[0]:
            return False
        data = os.read(self.fd, 65536)
        if not data:
            raise EOFError()
        self.raw.extend(data)
        self.stream.feed(data)
        return True

    def send(self, data):
        os.write(self.fd, data)

    def until(self, marker, timeout=6):
        end = time.monotonic() + timeout
        while marker not in "\n".join(self.screen.display):
            if not self.read(end - time.monotonic()):
                raise AssertionError((marker, self.lines()))

    def settle(self, interval=0.18):
        end = time.monotonic() + interval
        while self.read(end - time.monotonic()):
            pass

    def lines(self):
        return {i+1: line.rstrip() for i, line in enumerate(self.screen.display) if line.strip()}

    def snapshot(self):
        def cell(c):
            return tuple(c if isinstance(c, Cell) else Cell(*c, False))

        return [[cell(self.screen.buffer[y][x]) for x in range(self.screen.columns)]
                for y in range(self.screen.lines)]


@contextlib.contextmanager
def session(binary, case, cols, rows, color=False):
    with tempfile.TemporaryDirectory() as tmp, http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), Provider
    ) as server:
        server.ready = threading.Event()
        server.closed = threading.Event()
        server.requests = []
        server.gate = threading.Event()
        server.case = case
        threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True).start()
        work = Path(tmp) / "work"
        work.mkdir()
        agent = Path(tmp) / ".pi/agent"
        agent.mkdir(parents=True)
        env = dict(HOME=tmp, PATH=os.environ["PATH"], TMPDIR=tmp, PWD=str(work),
                   PI_CODING_AGENT_DIR=str(agent), PI_OFFLINE="1", PI_SKIP_VERSION_CHECK="1",
                   PI_SKIP_TELEMETRY="1", TERM="xterm-256color", LANG="C.UTF-8")
        if not color:
            env["NO_COLOR"] = "1"
        model = dict(id="test-model", name="Test Model", reasoning=False, input=["text"],
                     contextWindow=65536, maxTokens=2048,
                     cost=dict(input=0, output=0, cacheRead=0, cacheWrite=0))
        provider = dict(api="openai-completions", baseUrl=f"http://127.0.0.1:{server.server_port}/v1",
                        apiKey="fixture-only", models=[model])
        (agent / "models.json").write_text(json.dumps({"providers": {"local": provider}}))
        settings = dict(defaultProvider="local", defaultModel="test-model")
        if case == "queue-all":
            settings.update(steeringMode="all", followUpMode="all")
        (agent / "settings.json").write_text(json.dumps(settings))
        (work / "note.txt").write_text("File text\n")
        os.mkfifo(work / "gate")
        master, slave = pty.openpty()
        termios.tcsetwinsize(slave, (rows, cols))
        saved = work / "saved.jsonl"
        startup = [] if case.startswith("queue") else ["First question"]
        proc = subprocess.Popen([binary, "--offline", "--model", "local/test-model",
                                 "--session", saved, *startup], cwd=work, env=env,
                                stdin=slave, stdout=slave, stderr=slave, start_new_session=True)
        os.close(slave)
        try:
            yield Screen(master, cols, rows), server, saved
        finally:
            # Release any blocked FIFO reader even on a failed assertion.
            if case.startswith("shell"):
                with contextlib.suppress(OSError):
                    os.close(os.open(work / "gate", os.O_WRONLY | os.O_NONBLOCK))
            if proc.poll() is None:
                os.killpg(proc.pid, signal.SIGKILL)
            proc.wait()
            os.close(master)
            server.shutdown()
            server.gate.set()



WSL = "microsoft" in Path("/proc/version").read_text().lower()
FOLLOW = b"\x11" if WSL else b"\x1b\r"
DEQUEUE = b"\x1bq" if WSL else b"\x1b[1;3A"


def grid(term):
    # Compare the exact screen, allowing only animation phase and wall-clock digits.
    cells = term.snapshot()
    for row in cells:
        line = "".join(c[0] for c in row)
        for match in re.finditer(r"[\u280b\u2819\u2839\u2838\u283c\u2834\u2826\u2827\u2807\u280f](?= Working)", line):
            row[match.start()] = ("*", *row[match.start()][1:])
        for match in re.finditer(r"(?:Elapsed|Took) (\d+\.\d)s", line):
            for i in range(*match.span(1)):
                if row[i][0].isdigit():
                    row[i] = ("#", *row[i][1:])
    cursor = term.screen.cursor
    return cells, (cursor.x, cursor.y, cursor.hidden)


def capture(binary, case, cols=80, rows=24, color=False):
    frames = {}
    elapsed = None
    with session(binary, case, cols, rows, color) as (term, srv, saved):
        def snap(label):
            term.settle()
            frames[label] = grid(term)

        def enqueue(text, key, marker):
            term.send(text.encode())
            term.until(text)
            term.send(key)
            term.until(marker)

        def check_request(n, roles, text):
            messages = srv.requests[n - 1]
            assert [m["role"] for m in messages] == roles.split(), messages[1:]
            assert text in str(messages[-1]["content"]), messages[-1]

        if case.startswith("queue"):
            term.until("test-model", 10)
            # Pi paints the footer before its asynchronous startup finishes.
            while term.read(0.35):
                pass
            term.send(b"First question")
            term.until("First question")
            term.send(b"\r")
        if case == "length":
            term.until("Reply 2", 10)
            snap("rejected")
            assert len(srv.requests) == 2
            results = [e["message"] for e in map(json.loads, saved.read_text().splitlines())
                       if e.get("message", {}).get("role") == "toolResult"]
            assert [m["toolCallId"] for m in results] == ["c0", "c1"], results
            errors = [m for m in srv.requests[1] if m["role"] == "tool"]
            assert [m["tool_call_id"] for m in errors] == ["c0", "c1"]
            for i, result in enumerate(results):
                assert not (saved.parent / f"probe{i}.txt").exists(), "truncated write executed"
                assert result["isError"] and result["details"] == {} and "durationMs" not in result
                text = result["content"][0]["text"]
                assert "output token limit" in text and errors[i]["content"] == text
            return frames, elapsed
        if case == "coding":
            term.until("Reply 4", 10)
            snap("tools")
            assert (saved.parent / "out.txt").read_text() == "after"
            assert len(srv.requests) == 4
            return frames, elapsed
        if case == "headers":
            assert srv.ready.wait(8)
            term.until("Working")
        else:
            term.until("Partial answer", 10)
        shell = case.startswith("shell")
        if shell:
            term.until("Elapsed")
        snap("stream")
        if shell:
            assert case == "shell-quiet" or "STARTED" in [l.strip() for l in term.lines().values()]
            leader = int((saved.parent / "leader").read_text())
        if case.startswith("error-"):
            if case != "error-follow":
                enqueue("change direction", b"\r", "Steering:")
            if case != "error-steer":
                enqueue("later", FOLLOW, "Follow-up:")
            snap("pending")
            srv.gate.set()
            both = case == "error-both"
            term.until("Reply 3" if both else "Reply 2")
            snap("continued")
            assert len(srv.requests) == (3 if both else 2)
            check_request(2, "system user user", "later" if case == "error-follow" else "change direction")
            if both:
                check_request(3, "system user user assistant user", "later")
            saved_msgs = [e["message"] for e in map(json.loads, saved.read_text().splitlines())
                          if e.get("type") == "message" and e["message"]["role"] != "system"]
            assert saved_msgs[1]["stopReason"] == "error"
            assert saved_msgs[-1]["stopReason"] == "stop"
            return frames, elapsed
        if case not in ("finish", "headers"):
            enqueue("change direction", b"\r", "Steering:")
            snap("queued")
        if case in ("steer", "restore", "shell-steer"):
            enqueue("later", FOLLOW, "Follow-up:")
            snap("both")
        if case.startswith("queue"):
            enqueue("later", FOLLOW, "Follow-up: later")
            enqueue("second", b"\r", "Steering: second")
            enqueue("last", FOLLOW, "Follow-up: last")
            snap("multiple")
            srv.gate.set()
            groups = [["change direction", "second"], ["later", "last"]]
            if case == "queue-one":
                groups = [[text] for group in groups for text in group]
            term.until(f"Reply {1+len(groups)}")
            snap("end")
            assert len(srv.requests) == 1 + len(groups)
            for msgs, group in zip(srv.requests[1:], groups, strict=True):
                assert [m["content"][0]["text"] for m in msgs[-len(group):]] == group
                assert msgs[-len(group)-1]["role"] == "assistant"
        elif case in ("steer", "shell-steer"):
            if shell:
                with open(saved.parent / "gate", "w", opener=lambda p, f: os.open(p, f | os.O_NONBLOCK)) as gate:
                    gate.write("RELEASED\n")
            else:
                srv.gate.set()
            term.until("Reply 3")
            snap("end")
            check_request(2, "system user assistant tool user", "change direction")
            check_request(3, "system user assistant tool user assistant user", "later")
            assert len(srv.requests) == 3
        elif case == "finish":
            srv.gate.set()
            term.until("Partial answer complete.")
            snap("end")
            assert len(srv.requests) == 1
        else:
            if case == "restore":
                term.send(b"draft")
                term.until("draft")
                term.send(DEQUEUE)
                term.until("Restored 2")
                snap("dequeued")
            start = time.monotonic()
            term.send(b"\x1b")
            term.until("Operation aborted", 1.5)
            elapsed = round((time.monotonic() - start) * 1000)
            snap("aborted")
            if shell:
                assert not Path(f"/proc/{leader}").exists(), "shell still running"
            else:
                assert srv.closed.wait(1), "provider connection still open"
            assert len(srv.requests) == 1
            messages = [e["message"] for e in map(json.loads, saved.read_text().splitlines())
                        if e.get("type") == "message"]
            assert messages[-1]["stopReason"] == "aborted", messages
            if shell:
                assert messages[-2]["isError"] and "Command aborted" in str(messages[-2]["content"])
            elif case != "headers":
                assert "Partial answer" in str(messages[-1]["content"])
            if case == "headers":
                term.send(b"change direction")
                term.until("change direction")
            term.send(b"\r")
            term.until("Reply 2")
            snap("resumed")
            check_request(2, "system user assistant tool user" if shell else "system user user",
                          "change direction")
            assert len(srv.requests) == 2
            if case == "restore":
                assert "change direction\n\nlater\n\ndraft" == srv.requests[1][-1]["content"][0]["text"]
        return frames, elapsed


def compare(reference, actual):
    assert reference.keys() == actual.keys()
    for label, (expected, cursor) in reference.items():
        observed, position = actual[label]
        for y, (a, b) in enumerate(zip(expected, observed, strict=True)):
            for x, (left, right) in enumerate(zip(a, b, strict=True)):
                if left != right:
                    raise AssertionError((label, y + 1, x + 1, left, right,
                                          "".join(c[0] for c in a), "".join(c[0] for c in b)))
        assert cursor == position, (label, cursor, position)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("spurt", type=Path)
    parser.add_argument("pi", type=Path)
    parser.add_argument("--cases", nargs="+", default=["finish", "headers", "abort", "steer",
                                                      "shell", "shell-steer", "restore",
                                                      "shell-quiet", "coding", "queue-one", "queue-all",
                                                      "length", "error-steer", "error-follow", "error-both"])
    parser.add_argument("--sizes", nargs="+", default=["80x24", "60x22", "120x32"])
    args = parser.parse_args()
    count = failures = 0
    for size in args.sizes:
        cols, rows = map(int, size.split("x"))
        for case in args.cases:
            try:
                reference, pi_ms = capture(args.pi.resolve(), case, cols, rows, cols != 80)
                observed, spurt_ms = capture(args.spurt.resolve(), case, cols, rows, cols != 80)
                compare(reference, observed)
            except AssertionError as exc:
                failures += 1
                print("FAIL", size, case, str(exc)[:380] or repr(exc), flush=True)
                continue
            count += len(reference)
            timing = "" if pi_ms is None else f", Escape to abort visible Pi {pi_ms} ms, Spurt {spurt_ms} ms"
            print(f"PASS {size} {case}, {len(reference)} screens{timing}", flush=True)
    print(f"{count} matching screens, {failures} failed scenarios")
    raise SystemExit(int(bool(failures)))
