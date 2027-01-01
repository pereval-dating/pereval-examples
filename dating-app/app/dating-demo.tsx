"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { LikePage, MatchPage, MemberInput, Profile } from "pereval-dating";
import { readActivity, readChat, readFeed, reactToProfile, resetDemo, restoreDemo, sendMessage, startDemo, undoReaction } from "./actions";
import { ProfileCard } from "./profile-card";
import { FilterPanel } from "./filter-panel";
import { defaultFilters, interests, type Filters, validFilters } from "./feed-filters";

type Like = LikePage["items"][number] & { token: string };
type FeedCard = Profile & { token: string };
type Swipe = "like" | "skip" | "super";
type LastSwipe = { card: Profile; token: string; reaction: Swipe };
const filterStorageKey = "pereval-sandbox-filters-v2";

function allows(card: Profile | undefined, reaction: Swipe) {
  if (reaction === "skip") return true;
  return card?.actions?.[reaction === "like" ? "like" : "superlike"]?.enabled === true;
}

function savedFilters(): Filters {
  try {
    const saved: Filters = JSON.parse(localStorage.getItem(filterStorageKey) ?? "null");
    if (validFilters(saved)) return saved;
  } catch {
    // The demo still works when browser storage is unavailable.
  }
  return defaultFilters;
}
type Match = MatchPage["items"][number];
type ChatMessage = Extract<Awaited<ReturnType<typeof readChat>>, { ok: true }>["data"][number];
type View = "Feed" | "Likes" | "Matches" | "My profile";

export function DatingDemo() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [feed, setFeed] = useState<FeedCard[]>([]);
  const [filters, setFilters] = useState(defaultFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [lastSwipe, setLastSwipe] = useState<LastSwipe | null>(null);
  const [superDraft, setSuperDraft] = useState<string | null>(null);
  const actionRef = useRef<{ payload: string; id: string } | null>(null);
  const [likes, setLikes] = useState<Like[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [profile, setProfile] = useState<MemberInput | null>(null);
  const [view, setView] = useState<View>("Feed");
  const [chat, setChat] = useState<Match | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [chatRefresh, setChatRefresh] = useState(0);
  const sent = useRef<{ match: string; text: string; id: string } | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    let alive = true;
    const saved = savedFilters();
    setFilters(saved);
    restoreDemo(saved).then(result => {
      if (!alive) return;
      if (result.ok && result.data) {
        setFeed(result.data.feed);
        setLikes(result.data.likes);
        setMatches(result.data.matches);
        setProfile(result.data.profile);
      }
      if (!result.ok) setError(result.error);
      setLoading(false);
    }).catch(() => {
      if (!alive) return;
      setError("Could not load the demo. Try refreshing the page.");
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  const inDemo = profile !== null;
  useEffect(() => {
    if (!inDemo) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (document.visibilityState === "visible" && !busyRef.current) {
        const result = await readActivity().catch(() => null);
        if (!active) return;
        if (result?.ok && !busyRef.current) {
          setLikes(result.data.likes);
          setMatches(result.data.matches);
        }
      }
      timer = setTimeout(poll, 3500);
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [inDemo]);

  const matchId = chat?.match_id;
  useEffect(() => {
    if (!matchId) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    async function poll(id: string) {
      const result = await readChat(id).catch(() => null);
      if (!active) return;
      if (result?.ok) {
        setMessages(current => {
          const known = new Map(current.map(message => [message.id, message]));
          for (const message of result.data) known.set(message.id, message);
          return Array.from(known.values()).sort((a, b) => a.created_at.localeCompare(b.created_at));
        });
        if (!result.data.at(-1)?.mine) return;
      }
      if (++attempts < 16) timer = setTimeout(() => void poll(id), 1300);
    }
    void poll(matchId);
    return () => { active = false; clearTimeout(timer); };
  }, [matchId, chatRefresh]);

  function openChat(match: Match) {
    setMessages([]);
    setDraft("");
    setChat(match);
    setError("");
  }

  async function run(work: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong. Please retry.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function start() {
    void run(async () => {
      const result = await startDemo(filters);
      if (!result.ok) throw new Error(result.error);
      setFeed(result.data.feed);
      setLikes(result.data.likes);
      setMatches(result.data.matches);
      setProfile(result.data.profile);
    });
  }

  function reset() {
    void run(async () => {
      const result = await resetDemo();
      if (!result.ok) throw new Error(result.error);
      setFeed([]);
      setLikes([]);
      setMatches([]);
      setProfile(null);
      setView("Feed");
      setChat(null);
      setMessages([]);
      setNotice("");
      setLastSwipe(null);
      setSuperDraft(null);
      setShowFilters(false);
      actionRef.current = null;
      sent.current = null;
    });
  }

  function reference(...values: string[]) {
    const payload = JSON.stringify(values);
    if (actionRef.current?.payload !== payload) {
      actionRef.current = { payload, id: crypto.randomUUID() };
    }
    return actionRef.current.id;
  }

  function applyFilters(next: Filters) {
    void run(async () => {
      const result = await readFeed(next);
      if (!result.ok) throw new Error(result.error);
      setFilters(next);
      try {
        localStorage.setItem(filterStorageKey, JSON.stringify(next));
      } catch {
        // Filtering doesn't depend on storage.
      }
      setFeed(result.data);
      setShowFilters(false);
      setSuperDraft(null);
      setNotice("");
    });
  }

  function react(card: Profile, token: string, reaction: Swipe, message = "") {
    if (!allows(card, reaction)) return;
    void run(async () => {
      const id = card.network_id;
      const mode = card.actions?.superlike?.message_visibility;
      const required = message.trim() && (mode === "before_match" || mode === "after_match") ? mode : undefined;
      const ref = reference(id, reaction, message, required ?? "");
      const result = await reactToProfile(id, token, reaction, message, ref, required);
      if (!result.ok) throw new Error(result.error);

      actionRef.current = null;
      setFeed(items => items.filter(item => item.network_id !== id));
      setSuperDraft(null);
      setLastSwipe(result.data ? null : { card, token, reaction });
      if (reaction === "skip") {
        setNotice("Profile passed.");
        return;
      }

      setLikes(items => items.filter(item => item.from.network_id !== id));
      setNotice(result.data ? `You matched with ${card.display_name}. Open Matches to chat.`
        : reaction === "super" ? `Super like sent to ${card.display_name}.` : `You liked ${card.display_name}.`);
      const updates = await readActivity();
      if (updates.ok) {
        setLikes(updates.data.likes);
        setMatches(updates.data.matches);
      }
    });
  }

  function undo(swipe: LastSwipe) {
    void run(async () => {
      const { card, token, reaction } = swipe;
      const result = await undoReaction(card.network_id, token, reaction, reference(card.network_id, "undo", reaction));
      if (!result.ok) throw new Error(result.error);
      actionRef.current = null;
      setLastSwipe(null);
      setSuperDraft(null);
      setNotice(`Undid your last swipe on ${card.display_name}.`);
      const updated = await readFeed(filters);
      if (!updated.ok) throw new Error(updated.error);
      const restored = updated.data.find(item => item.network_id === card.network_id);
      setFeed(restored ? [restored, ...updated.data.filter(item => item !== restored)] : updated.data);
    });
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chat || !draft.trim()) return;
    const match = chat.match_id;
    const text = draft.trim();
    void run(async () => {
      if (sent.current?.text !== text || sent.current.match !== match) {
        sent.current = { match, text, id: crypto.randomUUID() };
      }
      const result = await sendMessage(match, text, sent.current.id);
      if (!result.ok) throw new Error(result.error);
      const message = result.data;
      setMessages(current => current.some(item => item.id === message.id) ? current : [...current, message]);
      sent.current = null;
      setDraft("");
      setChatRefresh(value => value + 1);
    });
  }

  const card = feed[0];
  const canLike = allows(card, "like");
  const canSuper = allows(card, "super");
  const visibility = card?.actions?.superlike?.message_visibility;
  const undoable = lastSwipe && !matches.some(match => match.with.network_id === lastSwipe.card.network_id)
    ? lastSwipe : null;
  const navigation: [View, number?][] = [["Feed"], ["Likes", likes.length], ["Matches", matches.length], ["My profile"]];
  return (
    <div className="shell">
      <header className="top">
        <a className="identity" href="https://pereval.dating/en/">Pereval <span>Sandbox</span></a>
        {(inDemo || error) && <button className="text-button" onClick={reset} disabled={busy}>Remove test profile</button>}
      </header>

      {loading ? <p role="status" className="state">Loading sandbox…</p> : !profile ? (
        <section className="intro">
          <h1>Try the dating flow</h1>
          <p>Create a fictional profile, browse the sandbox and see what happens when someone likes you back.</p>
          <div className="fixture"><strong>Alex Demo</strong><span>Moscow · Test profile</span></div>
          <button className="primary" onClick={start} disabled={busy}>{busy ? "Creating…" : "Create test profile"}</button>
        </section>
      ) : chat ? (
        <section className="chat" aria-label="Conversation">
          <button className="text-button" disabled={busy} onClick={() => setChat(null)}>← Back to matches</button>
          <h1>Chat with {chat.with.display_name}</h1>
          <p className="subtle">It’s a match. This sandbox profile replies automatically.</p>
          <ol className="messages" role="log" aria-label="Messages">
            {messages.map(message => <li className={message.mine ? "mine" : "theirs"} key={message.id}>{message.text}</li>)}
          </ol>
          <form onSubmit={send} className="compose">
            <label htmlFor="message" className="sr-only">Message</label>
            <input id="message" value={draft} maxLength={500} placeholder="Say hello…" disabled={busy}
              onChange={event => setDraft(event.currentTarget.value)} />
            <button type="submit" className="primary" disabled={busy || !draft.trim()}>Send</button>
          </form>
        </section>
      ) : (
        <>
          <nav className="demo-nav" aria-label="Dating demo">
            {navigation.map(([item, count]) => <button key={item} type="button"
              className="text-button" aria-current={view === item ? "page" : undefined}
              onClick={() => { setView(item); setNotice(""); }}>{item}{count ? ` (${count})` : ""}</button>)}
          </nav>
          {notice && <p className="notice" role="status">{notice}</p>}
          {view === "Feed" && <section className="feed" aria-label="Feed">
            <div className="section-head">
              <div><h1>Browse</h1><p className="subtle">{filters.scope === "nearby" ? `${filters.city} · ${filters.radius} km` : "Worldwide"} · {feed.length} cards</p></div>
              <button type="button" className="secondary" aria-expanded={showFilters} disabled={busy}
                onClick={() => setShowFilters(open => !open)}>Filters</button>
            </div>
            {showFilters && <FilterPanel current={filters} busy={busy} onApply={applyFilters} />}
            {card ? <>
              <ProfileCard key={card.network_id} name={`${card.display_name}, ${card.age}`} label="Sandbox profile"
                detail={[card.city, card.country, card.distance_km == null ? null : `${card.distance_km} km away`].filter(Boolean).join(" · ")}
                bio={card.bio} photos={card.photos} tags={(card.intents ?? []).map(label => interests[label as keyof typeof interests]).filter(Boolean)}
                onSwipe={busy || superDraft !== null ? undefined : reaction => react(card, card.token, reaction)} />
              <div className="reactions">
                <button className="secondary" disabled={busy} onClick={() => react(card, card.token, "skip")}>Pass</button>
                <button className="secondary" disabled={busy || !canSuper} aria-expanded={superDraft !== null} onClick={() => setSuperDraft(value => value === null ? "" : null)}>Super like</button>
                <button className="primary" disabled={busy || !canLike} onClick={() => react(card, card.token, "like")}>Like</button>
              </div>
              {canSuper && superDraft !== null && <form className="super-like" onSubmit={event => {
                event.preventDefault();
                react(card, card.token, "super", visibility === "unsupported" ? "" : superDraft);
              }}>
                {visibility === "unsupported" ? <p>This profile accepts super likes without a note.</p> : <>
                  <label htmlFor="super-message">Add a message (optional)</label>
                  <textarea id="super-message" maxLength={200} value={superDraft} disabled={busy} onChange={event => setSuperDraft(event.currentTarget.value)} />
                  <p className="subtle">{visibility === "before_match" ? "The recipient may see this note before a match."
                    : visibility === "after_match" ? "The note is hidden until a match." : "When the note becomes visible depends on the recipient’s settings."}</p>
                </>}
                <button type="submit" className="primary" disabled={busy}>Send super like</button>
              </form>}
            </> : <p className="state">No profiles match these filters. Try another city or search worldwide.</p>}
            {undoable && <button className="text-button undo" disabled={busy} onClick={() => undo(undoable)}>Undo last swipe</button>}
          </section>}
          {view === "Likes" && <section className="feed" aria-label="Incoming likes">
            <h1>People who liked you</h1>
            {likes.length ? <ul className="people-list">{likes.map(({ from, token }) => (
              <li key={from.network_id}>
                <div className="person">
                  {from.photos[0] && <img src={from.photos[0]} alt="" />}
                  <div><strong>{from.display_name}, {from.age}</strong><p className="subtle">{from.city}</p>
                    <p className={from.super_like ? "super-label" : "subtle"}>{from.super_like ? "Super like" : "Like"}</p>
                    {from.super_like?.message && <p className="super-message">{from.super_like.message}</p>}
                  </div>
                </div>
                <button className="primary" disabled={busy || !allows(from, "like")} onClick={() => react(from, token, "like")}>Like back</button>
              </li>
            ))}</ul> : <p className="state">Incoming likes from the sandbox will appear here.</p>}
          </section>}
          {view === "Matches" && <section className="feed" aria-label="Matches">
            <h1>Matches</h1>
            {matches.length ? <ul className="people-list">{matches.map(match => (
              <li key={match.match_id}>
                <div className="person">
                  {match.with.photos[0] && <img src={match.with.photos[0]} alt="" />}
                  <div><strong>{match.with.display_name}</strong><p className="subtle">{match.with.city}</p></div>
                </div>
                <button className="secondary" onClick={() => openChat(match)} aria-label={`Chat with ${match.with.display_name}`}>Chat</button>
              </li>
            ))}</ul> : <p className="state">Mutual likes will appear here when the sandbox responds.</p>}
          </section>}
          {view === "My profile" && <section className="feed" aria-label="My profile">
            <h1>My test profile</h1>
            <ProfileCard name={profile.display_name} detail={`${profile.city?.name ?? "Test city"} · Test profile`}
              label="My test profile card" bio={profile.bio} photos={profile.photos} />
          </section>}
        </>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}
