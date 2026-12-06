"use server";

import { randomUUID } from "node:crypto";
import { ApiError, type Client } from "pereval-dating";
import { clearSession, connect, DemoError, demoProfile, errorMessage, isSandboxProfile, session } from "./pereval";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function perform<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

async function member(): Promise<[Client, string]> {
  const id = await session();
  if (!id) throw new DemoError("Create a test profile first.");
  return [await connect(), id];
}

async function sandboxFeed(client: Client, id: string) {
  const worldwide = await client.feed.list(id, { scope: "world", limit: 40 });
  const nearby = await client.feed.list(id, { scope: "nearby", limit: 20 });
  const profiles = [...nearby.items, ...worldwide.items].filter(isSandboxProfile);
  return [...new Map(profiles.map(profile => [profile.network_id, profile])).values()];
}

async function sandboxMatches(client: Client, id: string) {
  return (await client.matches.list(id)).items.filter(match => isSandboxProfile(match.with) && !match.frozen);
}

async function sandboxLikes(client: Client, id: string) {
  return (await client.likes.list(id)).items.filter(like => isSandboxProfile(like.from));
}

async function activity(client: Client, id: string) {
  const [likes, matches] = await Promise.all([sandboxLikes(client, id), sandboxMatches(client, id)]);
  return { likes, matches };
}

async function loadDemo(client: Client, id: string) {
  const [feed, updates] = await Promise.all([sandboxFeed(client, id), activity(client, id)]);
  return { feed, ...updates, profile: demoProfile() };
}

async function demoMatch(client: Client, id: string, matchId: string) {
  const match = (await sandboxMatches(client, id)).find(item => item.match_id === matchId);
  if (!match) throw new DemoError("This sandbox match is no longer available.");
  return match;
}

export async function startDemo() {
  return perform(async () => {
    const client = await connect();
    const id = (await session(true))!;
    await client.members.upsert(id, demoProfile());
    return loadDemo(client, id);
  });
}

export async function restoreDemo() {
  return perform(async () => {
    const id = await session();
    if (!id) return null;
    const client = await connect();
    try {
      return await loadDemo(client, id);
    } catch (error) {
      // A stale cookie from an interrupted setup can be reused by startDemo.
      if (error instanceof ApiError && error.status === 404) return null;
      if (error instanceof ApiError && error.code === "world_consent_required") {
        await client.members.upsert(id, demoProfile());
        return loadDemo(client, id);
      }
      throw error;
    }
  });
}

export async function reactToProfile(target: string, reaction: "like" | "skip" | "like-back") {
  return perform(async () => {
    const [client, id] = await member();
    if (reaction !== "like" && reaction !== "skip" && reaction !== "like-back") throw new DemoError("Unknown reaction.");
    const profiles = reaction === "like-back" ? (await sandboxLikes(client, id)).map(like => like.from) : await sandboxFeed(client, id);
    if (!profiles.some(profile => profile.network_id === target)) throw new DemoError("This sandbox profile is no longer available.");
    if (reaction === "skip") {
      await client.likes.dislike(id, target);
      return false;
    }
    const result = await client.likes.create({ from: id, to: target }, randomUUID());
    return result.matched;
  });
}

export async function readActivity() {
  return perform(async () => {
    const [client, id] = await member();
    return activity(client, id);
  });
}

export async function readChat(matchId: string) {
  return perform(async () => {
    const [client, id] = await member();
    await demoMatch(client, id, matchId);
    const { items } = await client.messages.list(matchId, id);
    return items
      .map(message => ({ ...message, mine: message.from === "me" }))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  });
}

export async function sendMessage(matchId: string, text: string, messageId: string) {
  return perform(async () => {
    const value = typeof text === "string" ? text.trim() : "";
    if (!value || value.length > 500) throw new DemoError("Enter a message of up to 500 characters.");
    if (!/^[0-9a-f-]{36}$/i.test(messageId)) throw new DemoError("Invalid message reference.");
    const [client, id] = await member();
    await demoMatch(client, id, matchId);
    const message = await client.messages.send(matchId, { from: id, text: value, client_message_id: messageId });
    return { ...message, mine: true };
  });
}

export async function resetDemo() {
  return perform(async () => {
    const id = await session();
    if (id) {
      const client = await connect();
      try {
        await client.members.remove(id, "account_deleted");
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
      await clearSession();
    }
    return null;
  });
}
