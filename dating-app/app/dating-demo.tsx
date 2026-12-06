"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { MatchPage, Profile } from "pereval-dating";
import { readChat, readMatches, reactToProfile, resetDemo, restoreDemo, sendMessage, startDemo } from "./actions";

type Match = MatchPage["items"][number];
type ChatMessage = Extract<Awaited<ReturnType<typeof readChat>>, { ok: true }>["data"][number];

export function DatingDemo() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feed, setFeed] = useState<Profile[] | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [pending, setPending] = useState<Profile | null>(null);
  const [chat, setChat] = useState<Match | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [chatRefresh, setChatRefresh] = useState(0);
  const sent = useRef<{ match: string; text: string; id: string } | null>(null);
  const gesture = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let alive = true;
    restoreDemo().then(result => {
      if (!alive) return;
      if (result.ok && result.data) {
        setFeed(result.data.feed);
        setMatches(result.data.matches);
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

  useEffect(() => {
    if (!pending) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    async function check() {
      const result = await readMatches().catch(() => null);
      if (!active) return;
      if (result?.ok) {
        setMatches(result.data);
        const match = result.data.find(item => item.with.network_id === pending?.network_id);
        if (match) {
          openChat(match);
          setPending(null);
          return;
        }
      }
      if (++attempts < 30) timer = setTimeout(check, 1000);
      else {
        setPending(null);
        setError("The sandbox has not returned the match yet. Check your matches again in a moment.");
      }
    }
    void check();
    return () => { active = false; clearTimeout(timer); };
  }, [pending]);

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
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Something went wrong. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  function start() {
    void run(async () => {
      const result = await startDemo();
      if (!result.ok) throw new Error(result.error);
      setFeed(result.data.feed);
      setMatches(result.data.matches);
    });
  }

  function reset() {
    void run(async () => {
      const result = await resetDemo();
      if (!result.ok) throw new Error(result.error);
      setFeed(null);
      setMatches([]);
      setPending(null);
      setChat(null);
      setMessages([]);
      sent.current = null;
    });
  }

  const card = feed?.[0];
  function react(reaction: "like" | "skip") {
    if (!card || pending) return;
    void run(async () => {
      const result = await reactToProfile(card.network_id, reaction);
      if (!result.ok) throw new Error(result.error);
      setFeed(items => items?.filter(item => item.network_id !== card.network_id) ?? []);
      if (reaction === "like") setPending(card);
    });
  }

  function checkMatches() {
    void run(async () => {
      const result = await readMatches();
      if (!result.ok) throw new Error(result.error);
      setMatches(result.data);
      if (result.data[0]) openChat(result.data[0]);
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

  return (
    <div className="shell">
      <header className="top">
        <a className="identity" href="https://pereval.dating/en/">Pereval <span>Sandbox</span></a>
        {feed !== null && <button className="text-button" onClick={reset} disabled={busy}>Remove test profile</button>}
      </header>

      {loading ? <p role="status" className="state">Loading sandbox…</p> : feed === null ? (
        <section className="intro">
          <h1>Try the dating flow</h1>
          <p>Create a fictional profile, browse the sandbox and see what happens when someone likes you back.</p>
          <div className="fixture"><strong>Alex Demo</strong><span>Moscow · Test profile</span></div>
          <button className="primary" onClick={start} disabled={busy}>{busy ? "Creating…" : "Create test profile"}</button>
        </section>
      ) : chat ? (
        <section className="chat" aria-label="Conversation">
          <button className="text-button" disabled={busy} onClick={() => setChat(null)}>← Back to feed</button>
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
        <section className="feed" aria-label="Feed">
          <div className="section-head">
            <h1>Browse</h1>
            <button className="text-button" onClick={checkMatches} disabled={busy || !!pending}>Matches{matches.length > 0 ? " (" + matches.length + ")" : ""}</button>
          </div>
          {pending ? <p className="state" role="status">Waiting for {pending.display_name} to like you back…</p> : card ? (
            <>
              <article className="profile" aria-label="Sandbox profile" onPointerDown={event => {
                if (!event.isPrimary || event.button !== 0) return;
                gesture.current = { x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }} onPointerCancel={() => { gesture.current = null; }} onPointerUp={event => {
                if (!event.isPrimary) return;
                const start = gesture.current;
                gesture.current = null;
                if (!start) return;
                const x = event.clientX - start.x;
                if (Math.abs(x) > 65 && Math.abs(x) > Math.abs(event.clientY - start.y)) react(x > 0 ? "like" : "skip");
              }}>
                {card.photos[0] && <img className="portrait" src={card.photos[0]} alt="" draggable={false} />}
                <div className="profile-info">
                  <h2>{card.display_name}, {card.age}</h2>
                  <p className="subtle">{card.city} · Sandbox</p>
                  {card.bio && <p>{card.bio}</p>}
                </div>
              </article>
              <div className="reactions">
                <button className="secondary" disabled={busy} onClick={() => react("skip")}>Skip</button>
                <button className="primary" disabled={busy} onClick={() => react("like")}>Like</button>
              </div>
            </>
          ) : <p className="state">You’ve seen the available cards. Open Matches or remove the test profile to start again.</p>}
        </section>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}
