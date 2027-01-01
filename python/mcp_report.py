"""Report sandbox delivery and checklist status using the Pereval SDK. Python 3.10+."""
import os
import sys

from pereval import ApiError, Client, RpcError


NETWORK = ("auth", "profile", "feed", "like", "match", "message", "events", "block",
           "report", "hide", "delete", "delivery_errors")
PARTNER = ("credentials", "consent", "retries", "webhook_signature", "polling_cursor",
           "event_processing")


class Stop(Exception):
    pass


def report(client):
    rpc = client.mcp.call
    catalog = rpc("tools/list")
    if catalog.get("isError", False) is not False:
        raise Stop("Cannot read the tool list.")
    names = {tool["name"] for tool in catalog["tools"]}

    def read(name):
        if name not in names:
            raise Stop(f"{name} is unavailable. Check your TEST MCP key and MCP permissions.")
        # The SDK unwraps the JSON-RPC envelope. A tool can still return isError.
        reply = rpc("tools/call", {"name": name, "arguments": {}})
        if reply.get("isError", False) is not False:
            raise Stop(f"{name} returned a tool error.")
        data = reply["structuredContent"]
        if data["mode"] != "sandbox":
            raise Stop("Expected a test connection.")
        return data

    if read("capabilities")["protocol_version"] != "2.0.0":
        raise Stop("Expected network protocol 2.0.0.")
    diagnostics = read("get_diagnostics")
    readiness = read("get_readiness")
    delivery = diagnostics["delivery"]
    if delivery["method"] not in ("webhook", "polling") or not isinstance(delivery["recent_errors"], list):
        raise Stop("Invalid delivery summary.")
    if readiness["delivery_method"] != delivery["method"]:
        raise Stop("Delivery method changed. Check the connection again.")
    lines = [f"Delivery: {delivery['method']}, recent delivery errors: {len(delivery['recent_errors'])}"]
    for label, field, expected in (("Network", "checks", NETWORK), ("Partner", "partner_checks", PARTNER)):
        rows = readiness[field]
        if len(rows) != len(expected) or {row["id"] for row in rows} != set(expected):
            raise Stop("Incomplete checklist.")
        lines.append(label)
        for row in rows:
            allowed = ("not_checked", "not_required")
            if field == "checks":
                allowed = (*allowed, "error") if row["id"] == "delivery_errors" else ("verified", "not_checked")
            if row["status"] not in allowed:
                raise Stop("Unknown check status.")
            for text in (row["next_step"], row["url"]):
                if not isinstance(text, str) or not text.isprintable():
                    raise Stop("Invalid checklist text.")
            if not row["url"].startswith("https://"):
                raise Stop("Invalid checklist link.")
            lines.append("  {id} {status} {next_step} {url}".format(**row))
    print("\n".join(lines))


if __name__ == "__main__":
    if len(sys.argv) != 1 or not os.environ.get("PEREVAL_MCP_KEY"):
        sys.exit("Set PEREVAL_MCP_KEY in this process's environment. Do not pass arguments.")
    try:
        with Client(mcp_key=os.environ["PEREVAL_MCP_KEY"]) as partner:
            report(partner)
    except Stop as exc:
        sys.exit(str(exc))
    except (ApiError, RpcError, OSError, KeyError, TypeError, ValueError, AttributeError):
        sys.exit("Report unavailable. Check the connection and response format.")
