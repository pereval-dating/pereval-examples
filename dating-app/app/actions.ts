"use server";

import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { ApiError, type Client } from "pereval-dating";
import { acceptsReaction, reactionToken, clearSession, connect, DemoError, demoProfile, errorMessage, isSandboxProfile, securedPhotos, session } from "./pereval";

import { cities, type Filters, validFilters } from "./feed-filters";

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

async function sandboxFeed(client: Client, id: string, filters: Filters) {
  if (!validFilters(filters)) throw new DemoError("Choose a valid age range and search radius.");
  const nearby = filters.scope === "nearby";
  const page = await client.feed.list(id, {
    scope: filters.scope,
    ...(nearby ? { ...cities[filters.city], city: filters.city, radius_km: filters.radius } : {}),
    age_min: filters.ageMin,
    age_max: filters.ageMax,
    language: filters.language || undefined,
    verified_only: filters.verified,
    limit: 50,
  }, undefined, false);
  return page.items.filter(isSandboxProfile).map(profile => ({
    ...securedPhotos(id, profile),
    token: reactionToken(id, profile.network_id),
  }));
}

async function sandboxMatches(client: Client, id: string) {
  return (await client.matches.list(id)).items.filter(match => isSandboxProfile(match.with) && !match.frozen)
    .map(match => ({ ...match, with: securedPhotos(id, match.with) }));
}

async function sandboxLikes(client: Client, id: string) {
  return (await client.likes.list(id, undefined, false)).items.filter(like => isSandboxProfile(like.from))
    .map(like => ({ ...like, from: securedPhotos(id, like.from), token: reactionToken(id, like.from.network_id) }));
}

async function activity(client: Client, id: string) {
  const [likes, matches] = await Promise.all([sandboxLikes(client, id), sandboxMatches(client, id)]);
  return { likes, matches };
}

async function loadDemo(client: Client, id: string, filters: Filters) {
  // Accepting a profile and publishing it are separate steps.
  for (let attempt = 0; ; ++attempt) {
    const status = await client.members.status(id);
    if (status.moderation === "rejected") throw new DemoError("The test profile was rejected. Remove it and check the photos.");
    if (status.visible === true) break;
    if (attempt === 19) throw new DemoError("The test profile is not visible yet. Reload the page to check again.");
    await sleep(3000);
  }
  const [feed, updates] = await Promise.all([sandboxFeed(client, id, filters), activity(client, id)]);
  return { feed, ...updates, profile: demoProfile() };
}

async function demoMatch(client: Client, id: string, matchId: string) {
  const match = (await sandboxMatches(client, id)).find(item => item.match_id === matchId);
  if (!match) throw new DemoError("This sandbox match is no longer available.");
  return match;
}

export async function startDemo(filters: Filters) {
  return perform(async () => {
    const client = await connect();
    const id = (await session(true))!;
    await client.members.upsert(id, demoProfile());
    return loadDemo(client, id, filters);
  });
}

export async function restoreDemo(filters: Filters) {
  return perform(async () => {
    const id = await session();
    if (!id) return null;
    const client = await connect();
    try {
      return await loadDemo(client, id, filters);
    } catch (error) {
      // A stale cookie from an interrupted setup can be reused by startDemo.
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  });
}

export async function readFeed(filters: Filters) {
  return perform(async () => {
    const [client, id] = await member();
    return sandboxFeed(client, id, filters);
  });
}

export async function reactToProfile(target: string, token: string, reaction: "like" | "skip" | "super", message: string, ref: string, visibility?: "before_match" | "after_match") {
  return perform(async () => {
    const [client, id] = await member();
    if (!acceptsReaction(id, target, token)) throw new DemoError("This sandbox profile is no longer available.");
    if (!/^[0-9a-f-]{36}$/i.test(ref)) throw new DemoError("Invalid action reference.");
    if (reaction === "skip") {
      await client.likes.dislike(id, target);
      return false;
    }
    if (reaction === "super") {
      if (typeof message !== "string" || Array.from(message.trim()).length > 200) throw new DemoError("Enter up to 200 characters.");
      return (await client.likes.create({
        local_id: id, network_id: target, super: true, message: message.trim(),
        require_message_visibility: message.trim() ? visibility : undefined,
      }, ref)).matched;
    }
    if (reaction !== "like") throw new DemoError("Unknown reaction.");
    return (await client.likes.create({ local_id: id, network_id: target }, ref)).matched;
  });
}

export async function undoReaction(target: string, token: string, reaction: "like" | "skip" | "super", ref: string) {
  return perform(async () => {
    const [client, id] = await member();
    if (!acceptsReaction(id, target, token)) throw new DemoError("This sandbox profile is no longer available.");
    if (!/^[0-9a-f-]{36}$/i.test(ref)) throw new DemoError("Invalid action reference.");
    if (reaction === "skip") await client.likes.undoDislike(id, target, ref);
    else if (reaction === "like" || reaction === "super") await client.likes.withdraw(id, target, ref);
    else throw new DemoError("Unknown reaction.");
    return null;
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
      .map(message => ({ ...message, mine: message.outgoing === true }))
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
    const message = await client.messages.send(matchId, { local_id: id, text: value, client_message_id: messageId });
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
