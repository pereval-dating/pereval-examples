import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Webhooks } from "pereval-dating";

// Simulate the sender. In a handler, use the raw body and X-Network-Signature.
const secret = "local-example-only";
const body = readFileSync(new URL("../fixtures/match-created.json", import.meta.url));
const signature = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
const hooks = new Webhooks(secret);
const inbox = new Map();
for (let i = 0; i < 2; i++) {
  const event = hooks.parse(body, signature);
  if (!inbox.has(event.id)) inbox.set(event.id, event);
}
assert.equal(inbox.size, 1);
assert.equal(hooks.verify(Buffer.concat([body, Buffer.from(" ")]), signature), false);
console.log("Stored events:", inbox.size);
