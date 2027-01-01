"""Exercise all four installed SDKs against a loopback-only HTTPS fixture."""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import ssl
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
NETWORK = {name: str(uuid4()) for name in ("Alice", "Bob")}
MATCH, MESSAGE = str(uuid4()), str(uuid4())


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def request_json(self):
        data = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        return json.loads(data) if data else {}

    def handle_api(self):
        case = self.server.case
        actor = {"Bearer one": "Alice", "Bearer two": "Bob"}[self.headers["Authorization"]]
        path = urlsplit(self.path).path
        ids = self.server.ids
        body = self.request_json()
        self.server.calls.append((self.command, path, actor))
        if self.command == "GET" and path == "/v2/capabilities":
            caps = dict(mode="sandbox", protocol_version="2.0.0", pair_actions=True)
            if actor == "Bob":
                if case == "unauthorized":
                    return 401, {"error": "unauthorized"}
                if case == "missing":
                    del caps["mode"]
                if case in ("live", "unknown"):
                    caps["mode"] = case
                if case == "other-protocol":
                    caps["protocol_version"] = "0.0.0"
            return 200, caps
        if self.command == "PUT":
            assert path.startswith("/v2/members/") and body["display_name"] == actor
            assert body["birth_date"] and body["consent"]["network"] is True
            assert body["photos"] == ["https://pereval.dating/sandbox/6.png"]
            ids[actor] = path.split("/")[-1]
            return 200, {"network_id": NETWORK[actor]}
        prefix = f"/v2/members/{ids[actor]}"
        if self.command == "DELETE":
            assert path == prefix
            del ids[actor]
            return 204, None
        if path == prefix + "/status":
            rejected = actor == "Bob" and case == "rejected"
            return 200, dict(visible=not rejected, moderation="rejected" if rejected else "ok",
                             network_id=NETWORK[actor])
        if path == prefix + "/feed":
            assert actor == "Alice"
            return 200, {"items": [dict(network_id=NETWORK["Bob"],
                                       actions={"like": {"enabled": case != "no-like"}})]}
        if path == prefix + "/likes":
            assert actor == "Bob"
            sender = dict(network_id=NETWORK["Alice"], actions={"like": {"enabled": case != "no-reply"}})
            if case == "missing-actions":
                del sender["actions"]
            return 200, {"items": [{"from": sender}]}
        if path == "/v2/likes":
            assert body["local_id"] == ids[actor]
            assert body["network_id"] == NETWORK["Bob" if actor == "Alice" else "Alice"]
            return 200, dict(matched=False) if actor == "Alice" else dict(matched=True, match_id=MATCH)
        if path == prefix + "/matches":
            return 200, {"items": [dict(match_id=MATCH)]}
        if path == f"/v2/matches/{MATCH}/messages":
            message = dict(message_id=MESSAGE, text="Hello!", outgoing=actor == "Bob")
            if self.command == "GET":
                assert actor == "Alice"
                return 200, {"items": [message]}
            assert body["local_id"] == ids["Bob"] and body["text"] == "Hello!"
            return 200, message
        if path == f"/v2/matches/{MATCH}/read":
            assert actor == "Alice" and body["up_to"] == MESSAGE
            return 200, {}
        raise AssertionError((self.command, path))

    def respond(self):
        status, content = self.handle_api()
        payload = json.dumps(content).encode() if content is not None else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        if status != 204:
            self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    do_GET = do_PUT = do_POST = do_DELETE = respond


def exercise(server, cert, tmp):
    env = dict(os.environ, PARTNER_A="one", PARTNER_B="two", SSL_CERT_FILE=str(cert),
               NODE_EXTRA_CA_CERTS=str(cert), PEREVAL_ORIGIN=f"https://127.0.0.1:{server.server_port}")
    env.pop("PEREVAL_SANDBOX_PHOTO", None)
    binary = tmp / "sandbox"
    subprocess.run(["go", "build", "-o", binary, "."], cwd=ROOT / "go", check=True)
    programs = {
        "go": [binary],
        "node": ["node", "sandbox.mjs"],
        "php": ["php", "-d", f"curl.cainfo={cert}", "sandbox.php"],
        "python": [".venv/bin/python", "sandbox.py"],
    }
    cases = ("ok", "unauthorized", "missing", "unknown", "live", "other-protocol",
             "rejected", "no-like", "no-reply", "missing-actions")
    for lang, command in programs.items():
        for case in cases:
            server.case, server.ids, server.calls = case, {}, []
            result = subprocess.run(command, cwd=ROOT / lang, env=env, timeout=20,
                                    capture_output=True, text=True)
            trace = server.calls
            assert (result.returncode == 0) == (case == "ok"), (lang, case, trace, result.stderr)
            assert trace[:2] == [("GET", "/v2/capabilities", n) for n in NETWORK], trace
            assert not server.ids, (lang, case, trace)
            if case in ("ok", "rejected", "no-like", "no-reply", "missing-actions"):
                assert sum(path.endswith("/status") for _, path, _ in trace) == 2, trace
                assert sum(m == "DELETE" for m, _, _ in trace) == 2, trace
                assert sum(m == "POST" and p == "/v2/likes" for m, p, _ in trace) == {
                    "ok": 2, "rejected": 0, "no-like": 0, "no-reply": 1, "missing-actions": 1,
                }[case], trace
                if case == "rejected":
                    assert not any(p.endswith("/feed") for _, p, _ in trace), trace
                if case == "ok":
                    assert ("GET", f"/v2/matches/{MATCH}/messages", "Alice") in trace, trace
            else:
                assert len(trace) == 2, trace
        print(lang, len(cases), "sandbox scenarios passed")


def main():
    if not __debug__:
        raise RuntimeError("Enable assertions for the fixture")
    with TemporaryDirectory() as work, ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as server:
        tmp = Path(work)
        cert, key = tmp / "localhost.pem", tmp / "key.pem"
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                        "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1",
                        "-keyout", key, "-out", cert], check=True, stderr=subprocess.PIPE)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        worker = Thread(target=server.serve_forever)
        worker.start()
        try:
            exercise(server, cert, tmp)
        finally:
            server.shutdown()
            worker.join()


if __name__ == "__main__":
    main()
