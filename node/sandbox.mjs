import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pereval-dating";

assert.ok(
  process.env.PARTNER_A &&
    process.env.PARTNER_B &&
    process.env.PARTNER_A !== process.env.PARTNER_B,
  "Set two different sandbox keys",
);
const [a, b] = ["PARTNER_A", "PARTNER_B"].map(
  (name) =>
    new Client(process.env[name] ?? "", { origin: process.env.PEREVAL_ORIGIN }),
);
for (const client of [a, b]) {
  const caps = await client.capabilities.get();
  assert.equal(caps.mode, "sandbox");
  console.log("Connected:", caps.mode, caps.protocol_version);
}
const id = randomUUID(),
  alice = "a-" + id,
  bob = "b-" + id;
function profile(name, gender) {
  return {
    display_name: name,
    gender,
    birth_year: new Date().getUTCFullYear() - 31,
    age_min: 25,
    age_max: 40,
    languages: ["en"],
    city: { name: "Moscow", country: "RU", lat: 55.7558, lon: 37.6173 },
    consent: {
      network: true,
      cross_language: false,
      given_at: new Date().toISOString(),
      text_version: "2026-10-24",
    },
    photos: ["https://example.com/" + name + ".jpg"],
  };
}
try {
  const x = await a.members.upsert(alice, profile("Alice", "female"));
  const y = await b.members.upsert(bob, profile("Bob", "male"));
  assert.ok(
    (await a.feed.list(alice)).items.some((p) => p.network_id === y.network_id),
  );
  assert.equal(
    (await a.likes.create({ from: alice, to: y.network_id })).matched,
    false,
  );
  assert.ok(
    (await b.likes.list(bob)).items.some(
      (l) => l.from.network_id === x.network_id,
    ),
  );
  const { match_id: match } = await b.likes.create({
    from: bob,
    to: x.network_id,
  });
  assert.ok(
    (await a.matches.list(alice)).items.some((m) => m.match_id === match),
  );
  const input = { from: bob, text: "Hello!", client_message_id: randomUUID() };
  const msg = await b.messages.send(match, input);
  assert.equal((await b.messages.send(match, input)).id, msg.id);
  const messages = (await a.messages.list(match, alice)).items;
  assert.equal(messages.length, 1);
  assert.equal(messages[0].text, input.text);
  await a.messages.markRead(match, alice, msg.id);
  console.log(
    "Alice found Bob. Both liked each other. Alice read Bob's message:",
    messages[0].text,
  );
} finally {
  await Promise.all([
    a.members.remove(alice, "account_deleted"),
    b.members.remove(bob, "account_deleted"),
  ]);
}
