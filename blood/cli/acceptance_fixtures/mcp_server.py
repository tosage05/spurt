#!/usr/bin/env python3
"""Minimal MCP stdio JSON-RPC server fixture for fx acceptance tests.

Speaks newline-delimited JSON-RPC 2.0 on stdin/stdout and supports
initialize, notifications/initialized, ping, tools/list and tools/call.
Tools: `echo` (returns "echo:<text>") and `add` (returns the sum of a+b).
"""
import json
import sys

TOOLS = [
    {
        "name": "echo",
        "description": "Echo the given text back",
        "inputSchema": {
            "type": "object",
            "properties": {"text": {"type": "string", "description": "Text to echo"}},
            "required": ["text"],
        },
    },
    {
        "name": "add",
        "description": "Add two integers",
        "inputSchema": {
            "type": "object",
            "properties": {"a": {"type": "integer"}, "b": {"type": "integer"}},
            "required": ["a", "b"],
        },
    },
]


def reply(obj):
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            continue
        method = req.get("method", "")
        rid = req.get("id")
        if rid is None:
            continue
        if method == "initialize":
            proto = req.get("params", {}).get("protocolVersion") or "2025-06-18"
            reply({"jsonrpc": "2.0", "id": rid, "result": {
                "protocolVersion": proto,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": "acceptance-echo", "version": "1.0.0"},
            }})
        elif method == "ping":
            reply({"jsonrpc": "2.0", "id": rid, "result": {}})
        elif method == "tools/list":
            reply({"jsonrpc": "2.0", "id": rid, "result": {"tools": TOOLS}})
        elif method == "tools/call":
            params = req.get("params", {}) or {}
            name = params.get("name", "")
            args = params.get("arguments", {}) or {}
            if name == "echo":
                text = "echo:" + str(args.get("text", ""))
                reply({"jsonrpc": "2.0", "id": rid, "result": {
                    "content": [{"type": "text", "text": text}], "isError": False}})
            elif name == "add":
                try:
                    total = int(args.get("a", 0)) + int(args.get("b", 0))
                    text = str(total)
                    is_err = False
                except Exception:
                    text = "bad arguments"
                    is_err = True
                reply({"jsonrpc": "2.0", "id": rid, "result": {
                    "content": [{"type": "text", "text": text}], "isError": is_err}})
            else:
                reply({"jsonrpc": "2.0", "id": rid, "result": {
                    "content": [{"type": "text", "text": "unknown tool: " + name}], "isError": True}})
        elif method == "resources/list":
            reply({"jsonrpc": "2.0", "id": rid, "result": {"resources": []}})
        elif method == "prompts/list":
            reply({"jsonrpc": "2.0", "id": rid, "result": {"prompts": []}})
        else:
            reply({"jsonrpc": "2.0", "id": rid,
                   "error": {"code": -32601, "message": "method not found: " + method}})


if __name__ == "__main__":
    main()
