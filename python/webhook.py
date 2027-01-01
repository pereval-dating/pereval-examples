"""Simulate two deliveries. Use the original body and header in a real handler."""
import hmac
from pathlib import Path

from pereval import Webhooks

secret = "local-example-only"
body = (Path(__file__).resolve().parents[1] / "fixtures" / "match-created.json").read_bytes()
signature = "sha256=" + hmac.digest(secret.encode(), body, "sha256").hex()
hooks = Webhooks(secret)
inbox = {}
for _ in range(2):
    event = hooks.parse(body, signature)
    inbox.setdefault(event["id"], event)
if len(inbox) != 1 or hooks.verify(body + b" ", signature):
    raise RuntimeError("Unexpected webhook result")
print("Stored events:", len(inbox))
