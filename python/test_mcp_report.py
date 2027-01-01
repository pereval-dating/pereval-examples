"""Use the dedicated-key SDK with an in-memory transport. No credentials or network."""
import contextlib
import io
import json
import unittest

from pereval import Client, Response, RpcError
from mcp_report import NETWORK, PARTNER, Stop, report


def rows(names):
    return [{"id": name, "status": "not_checked", "next_step": "Test", "url": "https://example.org/"}
            for name in names]


class ReportTest(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.output = io.StringIO()
        self.caps = {"mode": "sandbox", "protocol_version": "2.0.0"}
        self.checks = {"mode": "sandbox", "delivery_method": "polling",
                       "checks": rows(NETWORK), "partner_checks": rows(PARTNER)}
        self.diagnostics = {"mode": "sandbox", "delivery": {"method": "polling", "recent_errors": []}}
        self.results = {name: {"structuredContent": data} for name, data in (
            ("capabilities", self.caps), ("get_diagnostics", self.diagnostics), ("get_readiness", self.checks),
        )}
        self.catalog = {"tools": [{"name": name} for name in self.results]}

    def send(self, request):
        self.assertEqual((request.method, request.url), ("POST", "https://example.org/mcp"))
        self.assertEqual(request.headers["Authorization"], "Bearer fixture")
        body = json.loads(request.content)
        if body["method"] == "tools/list":
            self.calls.append(body["method"])
            result = self.catalog
        else:
            self.assertEqual(body["method"], "tools/call")
            self.assertEqual(body["params"]["arguments"], {})
            name = body["params"]["name"]
            self.calls.append(name)
            result = self.results[name]
        reply = {"jsonrpc": "2.0", "id": body["id"]}
        if result is None:
            reply["error"] = {"code": -32602, "message": "Invalid params"}
        else:
            reply["result"] = result
        return Response(200, json.dumps(reply).encode())

    def run_report(self):
        with Client(mcp_key="fixture", origin="https://example.org", transport=self.send) as client:
            with contextlib.redirect_stdout(self.output):
                report(client)

    def test_checklists(self):
        self.run_report()
        self.assertEqual(self.calls, ["tools/list", "capabilities", "get_diagnostics", "get_readiness"])
        self.assertEqual(self.output.getvalue().count("not_checked"), 18)

    def test_stop_before_reports(self):
        for mode, protocol in (("live", "2.0.0"), ("unknown", "2.0.0"), ("sandbox", "1.0.0")):
            self.calls.clear()
            self.caps.update(mode=mode, protocol_version=protocol)
            with self.assertRaises(Stop):
                self.run_report()
            self.assertEqual(self.calls, ["tools/list", "capabilities"])

    def test_missing_tool(self):
        self.catalog["tools"].pop()
        with self.assertRaises(Stop):
            self.run_report()
        self.assertNotIn("get_readiness", self.calls)

    def test_incomplete_report(self):
        self.checks["checks"][-1] = self.checks["checks"][0]
        with self.assertRaises(Stop):
            self.run_report()
        self.assertEqual(self.output.getvalue(), "")

    def test_unsafe_text(self):
        for field, value in (("url", "file:///example"), ("next_step", "extra\nline"), ("next_step", True)):
            self.checks["checks"] = rows(NETWORK)
            self.checks["checks"][0][field] = value
            with self.assertRaises(Stop):
                self.run_report()
            self.assertEqual(self.output.getvalue(), "")

    def test_false_verification(self):
        self.checks["partner_checks"][0]["status"] = "verified"
        with self.assertRaises(Stop):
            self.run_report()
        self.assertEqual(self.output.getvalue(), "")

    def test_tool_error(self):
        self.results["get_diagnostics"]["isError"] = True
        with self.assertRaises(Stop):
            self.run_report()
        self.assertNotIn("get_readiness", self.calls)

    def test_rpc_error(self):
        self.results["get_diagnostics"] = None
        with self.assertRaises(RpcError):
            self.run_report()
        self.assertNotIn("get_readiness", self.calls)
