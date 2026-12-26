"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ago, api, first, usePoll, type Notice } from "./client";
import { Avatar, Sheet, Spinner, spring } from "./ui";

type Inbox = { unread: number; items: Notice[] };

/** A small mark on each face saying what happened. */
const MARK: Record<string, { icon: string; bg: string }> = {
  sos: { icon: "🚨", bg: "var(--sos)" },
  safe: { icon: "✓", bg: "var(--brand)" },
  checkin: { icon: "✓", bg: "var(--brand)" },
  post: { icon: "✎", bg: "#3b6fd8" },
  photo: { icon: "◼", bg: "#3b6fd8" },
  voice: { icon: "🎙", bg: "#3b6fd8" },
  reply: { icon: "💬", bg: "#7b5bd6" },
  mention: { icon: "@", bg: "#7b5bd6" },
  reaction: { icon: "❤", bg: "#e05a7a" },
  arrived: { icon: "📍", bg: "var(--brand)" },
  left: { icon: "↗", bg: "#8a8f8c" },
  speed: { icon: "⚠️", bg: "#d64545" },
  game: { icon: "🎲", bg: "#e0577a" },
  joined: { icon: "👋", bg: "var(--warm)" },
  drop: { icon: "🎁", bg: "#e0864a" },
  opened: { icon: "🎁", bg: "#e0864a" },
  buzz: { icon: "💛", bg: "#e8a43a" },
  plan: { icon: "📅", bg: "#3b82d6" },
  nudge: { icon: "🤍", bg: "var(--warm)" },
  test: { icon: "🔔", bg: "#8a8f8c" },
};

function Face({ n }: { n: Notice }) {
  const m = MARK[n.kind] ?? MARK.test;
  return (
    <span className="relative flex-none">
      {n.actor ? <Avatar p={n.actor} size={44} /> : <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--sunk)]"><Bell size={18} /></span>}
      <span className="absolute -bottom-0.5 -right-1 grid h-[22px] w-[22px] place-items-center rounded-full text-[11px] font-bold text-white ring-[2.5px] ring-[var(--bg)]" style={{ background: m.bg }}>{m.icon}</span>
    </span>
  );
}

/** One line: "Ravi checked in at Home". */
function Line({ n, me }: { n: Notice; me: string }) {
  const who = n.actor?.id === me ? "You" : n.actor?.name ?? "Someone";
  // Some lines are whole sentences ("Your surprise drop just opened"), some follow the name ("'s surprise drop…").
  if (/^Your /.test(n.text)) return <span className="block text-[15px] leading-snug">{n.text}</span>;
  return (
    <span className="block text-[15px] leading-snug">
      <b className="font-semibold">{who}</b>{n.text.startsWith("'") ? "" : " "}<span className={n.kind === "sos" ? "font-semibold text-[var(--sos)]" : ""}>{n.text}</span>
    </span>
  );
}

/**
 * Notifications inside the app: the bell, the list, and a banner when
 * something new lands while you're looking at FamCircle.
 */
export function useInbox(meId: string, onGo: (n: Notice) => void, onBuzz?: (n: Notice) => void) {
  const { data, refresh, setData } = usePoll<Inbox>("/api/notifications", 8_000);
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState<Notice | null>(null);
  const newest = useRef<string | null | undefined>(undefined);

  // A banner for anything new since the last look, except SOS, which has its own red banner.
  useEffect(() => {
    if (!data) return;
    const top = data.items[0];
    if (newest.current === undefined) {
      newest.current = top?.id ?? null;
      // Just opened: a gesture from the last 10 minutes that hasn't been seen still gets its full-screen moment.
      if (top && !top.read && top.kind === "buzz" && Date.now() - Date.parse(top.createdAt) < 10 * 60_000) onBuzz?.(top);
      return;
    }
    if (top && top.id !== newest.current) {
      newest.current = top.id;
      if (!top.read && top.kind === "buzz") onBuzz?.(top);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      else if (!top.read && top.kind !== "sos" && !open) setBanner(top);
    }
  }, [data, open, onBuzz]);
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner(null), 5000);
    return () => window.clearTimeout(t);
  }, [banner]);

  const show = async () => {
    setOpen(true);
    setBanner(null);
    // Fresh list first, so whatever just happened is in it; then clear the count.
    await refresh();
    setData((d) => (d ? { ...d, unread: 0 } : d));
    await api("/api/notifications", { body: {} }).catch(() => {});
  };
  const go = (n: Notice) => {
    setOpen(false);
    setBanner(null);
    if (!n.read) api("/api/notifications", { body: { id: n.id } }).then(refresh).catch(() => {});
    onGo(n);
  };

  const bell = (light = false) => (
    <button type="button" aria-label={data?.unread ? `Notifications, ${data.unread} new` : "Notifications"} onClick={show} className={`press relative grid h-[46px] w-[46px] flex-none place-items-center rounded-full ${light ? "bg-white/95 shadow-[0_8px_24px_-10px_rgba(0,0,0,.35)] backdrop-blur" : "bg-white"}`}>
      <Bell size={21} strokeWidth={2.1} />
      <AnimatePresence>
        {Boolean(data?.unread) && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={spring} className="num absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[var(--sos)] px-1 text-[11px] font-bold text-white ring-2 ring-white">
            {data!.unread > 99 ? "99+" : data!.unread}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );

  const today = new Date().toDateString();
  const items = data?.items ?? [];
  const groups = [
    { label: "New", list: items.filter((n) => !n.read) },
    { label: "Today", list: items.filter((n) => n.read && new Date(n.createdAt).toDateString() === today) },
    { label: "Earlier", list: items.filter((n) => n.read && new Date(n.createdAt).toDateString() !== today) },
  ].filter((g) => g.list.length);

  const ui = (
    <>
      <AnimatePresence>
        {banner && (
          <motion.button
            key={banner.id}
            type="button"
            onClick={() => go(banner)}
            initial={{ y: -90, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -90, opacity: 0 }}
            transition={spring}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            onDragEnd={(_, i) => i.offset.y < -30 && setBanner(null)}
            className="absolute inset-x-3 top-[max(env(safe-area-inset-top),10px)] z-[45] flex items-center gap-3 rounded-[22px] bg-white/97 p-3 text-left shadow-[0_18px_40px_-14px_rgba(0,0,0,.35)] ring-1 ring-[var(--line)] backdrop-blur"
          >
            <Face n={banner} />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2"><Line n={banner} me={meId} /></span>
              <span className="mt-0.5 block text-[12.5px] text-[var(--faint)]">{banner.circle ? `${banner.circle.emoji} ${banner.circle.name} · ` : ""}just now</span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>
      <Sheet open={open} onClose={() => setOpen(false)} title="Notifications">
        {!data && <div className="grid place-items-center py-14"><Spinner /></div>}
        {data && !items.length && (
          <div className="px-6 py-12 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-white"><Bell size={24} className="text-[var(--brand)]" /></span>
            <p className="mt-3 text-[16px] font-semibold">Nothing yet</p>
            <p className="mt-1 text-[14.5px] leading-snug text-[var(--soft)]">Check-ins, arrivals, new posts and anyone tagging you will show up here.</p>
          </div>
        )}
        {groups.map((g) => (
          <section key={g.label} className="mb-3">
            <h3 className="mb-1.5 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">{g.label}</h3>
            <ul className="overflow-hidden rounded-[22px] bg-white">
              {g.list.map((n, i) => (
                <li key={n.id} className={i ? "border-t border-[var(--line)]" : ""}>
                  <button type="button" onClick={() => go(n)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-[var(--sunk)]" style={{ background: n.kind === "sos" && !n.read ? "var(--sos-soft)" : undefined }}>
                    <Face n={n} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-3"><Line n={n} me={meId} /></span>
                      <span className="mt-0.5 block text-[12.5px] text-[var(--faint)]">{n.circle ? `${n.circle.emoji} ${n.circle.name} · ` : ""}{ago(n.createdAt)}</span>
                    </span>
                    {!n.read && <span className="h-2.5 w-2.5 flex-none rounded-full bg-[var(--brand)]" aria-label="New" />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </Sheet>
    </>
  );

  return { bell, ui, refresh, first };
}
