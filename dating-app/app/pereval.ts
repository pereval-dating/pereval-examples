import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { ApiError, Client, type MemberInput, type Profile } from "pereval-dating";

const cookieName = "pereval_demo_profile";
const profilePattern = /^next-demo-[0-9a-f-]{36}$/;
const sandboxPartner = "Песочница Перевала";
// Pereval fetches this file for moderation, so it needs a public HTTPS URL.
const demoPortrait = "https://raw.githubusercontent.com/pereval-dating/pereval-examples/7e3657ab4ef3b4d3e574ab55120d1c0d2427bf92/dating-app/assets/demo-portrait.png";
const demoPortraitPark = "https://raw.githubusercontent.com/pereval-dating/pereval-examples/f781204d966fab320ffc6e2edb388c2dfec6ef8b/dating-app/assets/demo-portrait-park.png";
const intents = ["serious", "casual", "friendship"] as const;

export class DemoError extends Error {}

export async function connect() {
  const key = process.env.PEREVAL_API_KEY;
  if (!key) throw new DemoError("Set PEREVAL_API_KEY on the server and restart the app.");
  const client = new Client(key, { origin: process.env.PEREVAL_ORIGIN });
  const caps = await client.capabilities.get();
  if (caps.mode !== "sandbox" || caps.protocol_version !== "2.0.0") {
    throw new DemoError("This example requires a Pereval sandbox key and protocol 2.0.0.");
  }
  return client;
}

export async function session(create = false) {
  const jar = await cookies();
  const saved = jar.get(cookieName)?.value;
  if (saved && profilePattern.test(saved)) return saved;
  if (!create) return null;
  const id = "next-demo-" + randomUUID();
  jar.set(cookieName, id, { httpOnly: true, sameSite: "strict", path: "/" });
  return id;
}

export async function clearSession() {
  (await cookies()).delete(cookieName);
}

export function demoProfile(): MemberInput {
  return {
    display_name: "Alex Demo",
    birth_date: "1994-09-17",
    gender: "male",
    age_min: 18,
    age_max: 100,
    languages: ["en", "ru", "fr", "de", "pt", "ja", "es"],
    city: { name: "Moscow", country: "RU", lat: 55.75, lon: 37.62 },
    photos: process.env.PEREVAL_SANDBOX_PHOTO
      ? [process.env.PEREVAL_SANDBOX_PHOTO]
      : [demoPortrait, demoPortraitPark],
    bio: "A fictional profile for the Pereval sandbox demo.",
    intents: [...intents],
    consent: {
      network: true,
      world: true,
      given_at: new Date().toISOString(),
      text_version: "sandbox-example-1",
    },
  };
}

export function isSandboxProfile(profile: Profile) {
  return profile.partner.name === sandboxPartner;
}

// Limit server actions to profiles the sandbox actually returned to this demo session.
export function reactionToken(member: string, target: string) {
  return createHmac("sha256", process.env.PEREVAL_API_KEY!)
    .update(JSON.stringify(["sandbox-reaction", member, target]))
    .digest("hex");
}

export function acceptsReaction(member: string, target: string, token: string) {
  if (typeof target !== "string" || typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return false;
  return timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(reactionToken(member, target), "hex"));
}

function photoToken(member: string, peer: string, key: string) {
  return createHmac("sha256", process.env.PEREVAL_API_KEY!)
    .update(JSON.stringify(["sandbox-photo", member, peer, key]))
    .digest("hex");
}

export function securedPhotos(member: string, profile: Profile): Profile {
  return {
    ...profile,
    photos: (profile.photos ?? []).map(source => {
      const key = createHash("sha256").update(source, "utf8").digest("hex");
      const query = new URLSearchParams({ peer: profile.network_id, key, proof: photoToken(member, profile.network_id, key) });
      return "/api/partner-photo?" + query;
    }),
  };
}

export function acceptsPhoto(member: string, peer: string, key: string, proof: string): boolean {
  if (!/^[0-9a-f-]{36}$/i.test(peer) || !/^[a-f0-9]{64}$/.test(key) || !/^[a-f0-9]{64}$/.test(proof)) return false;
  return timingSafeEqual(Buffer.from(proof, "hex"), Buffer.from(photoToken(member, peer, key), "hex"));
}

export function errorMessage(error: unknown) {
  if (error instanceof DemoError) return error.message;
  if (error instanceof ApiError) {
    if (error.code === "action_unavailable") return "This reaction has changed. Refresh the profile and choose again.";
    if (error.code === "matched") return "This like became a match and can no longer be undone.";
    if (error.code === "super_like_limit") return "You have reached the daily super like limit.";
    if (error.code === "entitlement_required") return "This action requires an entitlement for this sandbox key.";
    if (error.status === 401) return "Pereval rejected the key. Check your sandbox credentials.";
    if (error.status === 429) return "Pereval is receiving too many requests. Wait a moment and try again.";
    return "Pereval returned an error (" + error.status + "). Please retry.";
  }
  return "Could not reach Pereval. Check your connection and try again.";
}
