"use client";

import { useRef, useState } from "react";

type Props = {
  name: string;
  detail: string;
  bio?: string;
  photos: string[];
  label: string;
  tags?: string[];
  onSwipe?: (reaction: "skip" | "like") => void;
};

export function ProfileCard({ name, detail, bio, photos, label, tags, onSwipe }: Props) {
  const [index, setIndex] = useState(0);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const photo = photos[index];
  return (
    <article className="profile" aria-label={label} onPointerDown={event => {
      if (!onSwipe || !event.isPrimary || event.button !== 0 || (event.target as Element).closest("button")) return;
      gesture.current = { x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerCancel={() => { gesture.current = null; }} onPointerUp={event => {
      if (!event.isPrimary) return;
      const start = gesture.current;
      gesture.current = null;
      if (!start) return;
      const x = event.clientX - start.x;
      if (Math.abs(x) > 65 && Math.abs(x) > Math.abs(event.clientY - start.y)) onSwipe?.(x > 0 ? "like" : "skip");
    }}>
      {photo && (
        <div className="gallery">
          <img className="portrait" src={photo} alt={photos.length > 1 ? `Photo ${index + 1} of ${name}` : ""} draggable={false} />
          {photos.length > 1 && <div className="gallery-controls" aria-label="Profile photos">
            <button type="button" aria-label="Previous photo" onClick={() => setIndex(value => (value + photos.length - 1) % photos.length)}>‹</button>
            <span aria-live="polite">{index + 1} / {photos.length}</span>
            <button type="button" aria-label="Next photo" onClick={() => setIndex(value => (value + 1) % photos.length)}>›</button>
          </div>}
        </div>
      )}
      <div className="profile-info">
        <h2>{name}</h2>
        <p className="subtle">{detail}</p>
        {bio && <p>{bio}</p>}
        {!!tags?.length && <ul className="profile-tags">{tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
      </div>
    </article>
  );
}
