import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { ApiError, Client } from "pereval-dating";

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
  assert.equal(caps.protocol_version, "2.0.0");
  console.log("Connected:", caps.mode, caps.protocol_version);
}
const id = randomUUID(),
  alice = "a-" + id,
  bob = "b-" + id;
function profile(name, gender) {
  return {
    display_name: name,
    gender,
    birth_date: "1994-09-17",
    age_min: 25,
    age_max: 40,
    languages: ["en"],
    city: { name: "Moscow", country: "RU", lat: 55.75, lon: 37.62 },
    consent: {
      network: true,
      cross_language: false,
      given_at: new Date().toISOString(),
      text_version: "2026-10-24",
    },
    photos: [process.env.PEREVAL_SANDBOX_PHOTO || "https://pereval.dating/sandbox/6.png"],
  };
}
async function waitVisible(client, localId) {
  for (let attempt = 0; attempt < 20; ++attempt) {
    const status = await client.members.status(localId);
    if (status.moderation === "rejected") throw new Error("Test profile rejected");
    if (status.visible === true) return;
    await sleep(3000);
  }
  throw new Error("Test profile is still not visible");
}

async function cleanup(client, localId) {
  try {
    await client.members.remove(localId, "account_deleted");
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}

let startedBob = false;
try {
  const x = await a.members.upsert(alice, profile("Alice", "female"));
  startedBob = true;
  const y = await b.members.upsert(bob, profile("Bob", "male"));
  await waitVisible(a, alice);
  await waitVisible(b, bob);
  const page = await a.feed.list(alice, { limit: 50 });
  const card = page.items.find((p) => p.network_id === y.network_id);
  assert.equal(card?.actions?.like?.enabled, true, "Bob is missing or likes are unavailable");
  assert.equal(
    (await a.likes.create({ local_id: alice, network_id: y.network_id })).matched,
    false,
  );
  const inbox = await b.likes.list(bob, 50);
  const reply = inbox.items.find((l) => l.from.network_id === x.network_id);
  assert.equal(reply?.from.actions?.like?.enabled, true, "Alice's like is missing or a reply is unavailable");
  const { match_id: match } = await b.likes.create({
    local_id: bob,
    network_id: x.network_id,
  });
  assert.ok(match);
  assert.ok(
    (await a.matches.list(alice)).items.some((m) => m.match_id === match),
  );
  const input = { local_id: bob, text: "Hello!", client_message_id: randomUUID() };
  const msg = await b.messages.send(match, input);
  assert.ok(msg.message_id);
  assert.equal((await b.messages.send(match, input)).message_id, msg.message_id);
  const messages = (await a.messages.list(match, alice)).items;
  assert.equal(messages.length, 1);
  assert.equal(messages[0].text, input.text);
  assert.equal(messages[0].message_id, msg.message_id);
  await a.messages.markRead(match, alice, msg.message_id);
  console.log(
    "Alice found Bob. Both liked each other. Alice read Bob's message:",
    messages[0].text,
  );
} finally {
  try {
    await cleanup(a, alice);
  } finally {
    if (startedBob) await cleanup(b, bob);
  }
}
