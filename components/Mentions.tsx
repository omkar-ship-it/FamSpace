"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Fragment, useCallback, useMemo, useRef, useState } from "react";
import type { Member } from "./client";
import { Avatar, spring } from "./ui";

const first = (n: string) => n.split(" ")[0];

/**
 * @-mentions for any text box. Type "@" and the circle appears; pick
 * someone and "@Ravi" goes in. On send, `ids(text)` gives everyone still
 * tagged, so deleting a name un-tags them.
 */
export function useMentions(members: Member[], meId: string) {
  const [query, setQuery] = useState<string | null>(null);
  const picked = useRef(new Map<string, string>());
  const others = useMemo(() => members.filter((m) => m.id !== meId), [members, meId]);
  const matches = query === null ? [] : others.filter((m) => m.name.toLowerCase().includes(query.toLowerCase()) || (m.nickname ?? "").toLowerCase().includes(query.toLowerCase())).slice(0, 5);

  /** Call from onChange with the textarea, after updating the text. */
  const track = useCallback((el: HTMLTextAreaElement) => {
    const upto = el.value.slice(0, el.selectionStart ?? el.value.length);
    const m = /(?:^|\s)@([\p{L}\p{N}]*)$/u.exec(upto);
    setQuery(m ? m[1] : null);
  }, []);

  /** Swap the half-typed "@ra" for "@Ravi ". Returns the new text. */
  const pick = useCallback((el: HTMLTextAreaElement, m: Member) => {
    const caret = el.selectionStart ?? el.value.length;
    const before = el.value.slice(0, caret).replace(/@([\p{L}\p{N}]*)$/u, `@${first(m.name)} `);
    const text = before + el.value.slice(caret);
    picked.current.set(first(m.name), m.id);
    setQuery(null);
    // Put the cursor right after the name, unless they've already carried on typing.
    requestAnimationFrame(() => { el.focus(); if (el.value === text) el.setSelectionRange(before.length, before.length); });
    return text;
  }, []);

  const ids = useCallback((text: string) => {
    const out = new Set<string>();
    for (const [name, id] of picked.current) if (new RegExp(`@${name}(?![\\p{L}\\p{N}])`, "u").test(text)) out.add(id);
    // Typed by hand without picking from the list still counts.
    for (const m of others) if (new RegExp(`@${first(m.name)}(?![\\p{L}\\p{N}])`, "iu").test(text)) out.add(m.id);
    return [...out];
  }, [others]);

  const reset = useCallback(() => { picked.current.clear(); setQuery(null); }, []);

  return { matches, open: query !== null && matches.length > 0, track, pick, ids, reset, close: () => setQuery(null) };
}

/** The list that floats above the text box. */
export function MentionList({ open, matches, onPick }: { open: boolean; matches: Member[]; onPick: (m: Member) => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.ul role="listbox" aria-label="Tag someone" initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6 }} transition={spring} className="absolute bottom-full left-2 right-2 z-30 mb-2 overflow-hidden rounded-[20px] bg-white py-1.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,.3)] ring-1 ring-[var(--line)]">
          <li className="px-4 pb-1 pt-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Tag someone</li>
          {matches.map((m) => (
            <li key={m.id}>
              <button type="button" role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(m)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-[var(--sunk)]">
                <Avatar p={m} size={32} />
                <span className="min-w-0 flex-1 truncate text-[15.5px] font-medium">{m.name}</span>
                {m.nickname && <span className="text-[13px] text-[var(--faint)]">{m.nickname}</span>}
              </button>
            </li>
          ))}
        </motion.ul>
      )}
    </AnimatePresence>
  );
}

/** Web addresses in text become tappable. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+|www\.[^\s]+\.[^\s]+)/gi);
  return (
    <>
      {parts.map((s, i) =>
        i % 2 ? (
          <a key={i} href={s.startsWith("http") ? s : `https://${s}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="break-all font-medium text-[#2563c9] underline decoration-[#2563c9]/30 underline-offset-2">{s.replace(/^https?:\/\//, "").replace(/\/$/, "")}</a>
        ) : (
          <Fragment key={i}>{s}</Fragment>
        )
      )}
    </>
  );
}

/** Text with @names in the circle drawn as tags, and links you can tap. */
export function Rich({ text, members }: { text: string; members: { name: string }[] }) {
  const names = members.map((m) => first(m.name)).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length || !text.includes("@")) return <Linked text={text} />;
  const re = new RegExp(`@(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    parts.push(<Linked key={`t${last}`} text={text.slice(last, m.index)} />);
    parts.push(<span key={`m${m.index}`} className="rounded-[6px] bg-[var(--brand-soft)] px-1 font-semibold text-[var(--brand-ink)]">{m[0]}</span>);
    last = (m.index ?? 0) + m[0].length;
  }
  parts.push(<Linked key="end" text={text.slice(last)} />);
  return <>{parts}</>;
}
