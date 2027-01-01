"""Run only with two dedicated sandbox partners."""

import asyncio
import os
from datetime import datetime, timezone
from uuid import uuid4

from pereval import ApiError, AsyncClient, Client


def profile(name, gender):
    now = datetime.now(timezone.utc)
    return dict(
        display_name=name,
        gender=gender,
        birth_date="1994-09-17",
        age_min=25,
        age_max=40,
        languages=["en"],
        city=dict(name="Moscow", country="RU", lat=55.75, lon=37.62),
        consent=dict(
            network=True,
            cross_language=False,
            given_at=now.isoformat(),
            text_version="2026-10-24",
        ),
        photos=[os.getenv("PEREVAL_SANDBOX_PHOTO") or "https://pereval.dating/sandbox/6.png"],
    )


async def wait_visible(a, alice, b, bob):
    for _ in range(20):
        statuses = a.members.status(alice), await b.members.status(bob)
        if any(s["moderation"] == "rejected" for s in statuses):
            raise RuntimeError("Test profile rejected")
        if all(s["visible"] is True for s in statuses):
            return
        await asyncio.sleep(3)
    raise RuntimeError("Test profiles are still not visible")


def can_like(card, network_id):
    actions = card.get("actions") or {}
    return card["network_id"] == network_id and (actions.get("like") or {}).get("enabled") is True


async def run(a, b):
    caps = a.capabilities.get()
    other = await b.capabilities.get()
    for info in (caps, other):
        if info["mode"] != "sandbox" or info["protocol_version"] != "2.0.0":
            raise RuntimeError("Expected sandbox mode and protocol 2.0.0")
    alice, bob = str(uuid4()), str(uuid4())
    started_bob = False
    try:
        x = a.members.upsert(alice, profile("Alice", "female"))
        started_bob = True
        y = await b.members.upsert(bob, profile("Bob", "male"))
        await wait_visible(a, alice, b, bob)
        page = a.feed.list(alice, {"limit": 50})
        if not any(can_like(card, y["network_id"]) for card in page["items"]):
            raise RuntimeError("Bob is missing or likes are unavailable")
        first = a.likes.create({"local_id": alice, "network_id": y["network_id"]})
        assert first["matched"] is False
        inbox = await b.likes.list(bob, 50)
        if not any(can_like(item["from"], x["network_id"]) for item in inbox["items"]):
            raise RuntimeError("Alice's like is missing or a reply is unavailable")
        reply = await b.likes.create({"local_id": bob, "network_id": x["network_id"]})
        assert reply["matched"] is True
        match = reply["match_id"]
        assert any(m["match_id"] == match for m in a.matches.list(alice)["items"])
        body = {"local_id": bob, "text": "Hello!", "client_message_id": str(uuid4())}
        msg = await b.messages.send(match, body)
        assert msg["message_id"]
        retry = await b.messages.send(match, body)
        assert retry["message_id"] == msg["message_id"]
        messages = a.messages.list(match, alice)["items"]
        assert len(messages) == 1 and messages[0]["text"] == body["text"]
        assert messages[0]["message_id"] == msg["message_id"]
        a.messages.mark_read(match, alice, msg["message_id"])
        print(
            "Alice found Bob. Both liked each other. Alice read Bob's message:",
            messages[0]["text"],
        )
    finally:
        try:
            a.members.remove(alice, "account_deleted")
        except ApiError as error:
            if error.status != 404:
                raise
        finally:
            if started_bob:
                try:
                    await b.members.remove(bob, "account_deleted")
                except ApiError as error:
                    if error.status != 404:
                        raise


async def main():
    if os.environ["PARTNER_A"] == os.environ["PARTNER_B"]:
        raise ValueError("Use separate sandbox partners")
    options = {"origin": os.environ.get("PEREVAL_ORIGIN", "https://api.pereval.dating")}
    with Client(os.environ["PARTNER_A"], **options) as a:
        async with AsyncClient(os.environ["PARTNER_B"], **options) as b:
            await run(a, b)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Enable assertions to run the demo")
    asyncio.run(main())
