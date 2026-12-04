"""Run only with two dedicated sandbox partners."""

import asyncio
import os
from datetime import datetime, timezone
from uuid import uuid4

from pereval import AsyncClient, Client


def profile(name, gender):
    now = datetime.now(timezone.utc)
    return dict(
        display_name=name,
        gender=gender,
        birth_year=now.year - 31,
        age_min=25,
        age_max=40,
        languages=["en"],
        city=dict(name="Moscow", country="RU", lat=55.7558, lon=37.6173),
        consent=dict(
            network=True,
            cross_language=False,
            given_at=now.isoformat(),
            text_version="2026-10-24",
        ),
        photos=["https://example.com/" + name + ".jpg"],
    )


async def run(a, b):
    caps = a.capabilities.get()
    other = await b.capabilities.get()
    for info in (caps, other):
        if info["mode"] != "sandbox":
            raise RuntimeError("Expected sandbox mode")
    alice, bob = str(uuid4()), str(uuid4())
    try:
        x = a.members.upsert(alice, profile("Alice", "female"))
        y = await b.members.upsert(bob, profile("Bob", "male"))
        assert any(
            p["network_id"] == y["network_id"] for p in a.feed.list(alice)["items"]
        )
        assert not a.likes.create({"from": alice, "to": y["network_id"]})["matched"]
        assert any(
            like["from"]["network_id"] == x["network_id"]
            for like in (await b.likes.list(bob))["items"]
        )
        match = (await b.likes.create({"from": bob, "to": x["network_id"]}))["match_id"]
        assert any(m["match_id"] == match for m in a.matches.list(alice)["items"])
        body = {"from": bob, "text": "Hello!", "client_message_id": str(uuid4())}
        msg = await b.messages.send(match, body)
        assert (await b.messages.send(match, body))["id"] == msg["id"]
        messages = a.messages.list(match, alice)["items"]
        assert len(messages) == 1 and messages[0]["text"] == body["text"]
        a.messages.mark_read(match, alice, msg["id"])
        print(
            "Alice found Bob. Both liked each other. Alice read Bob's message:",
            messages[0]["text"],
        )
    finally:
        try:
            a.members.remove(alice, "account_deleted")
        finally:
            await b.members.remove(bob, "account_deleted")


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
