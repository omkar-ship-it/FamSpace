"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, ChevronLeft, ChevronRight, Lock, MapPin, Plus, Repeat as RepeatIcon, Sparkles, Trash2, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, first, useNow, type CircleState, type Person } from "./client";
import { occurrences, type Repeat } from "@/lib/occur";
import { RITUAL_GROUPS, RITUALS, ritualStart, STARTER_RITUALS, type Ritual, type RitualGroup } from "@/lib/rituals";
import { Avatar, PLACE_ICON, Sheet, Spinner, spring, useToast } from "./ui";

export type Plan = {
  id: string; title: string; emoji: string; startsAt: string; endsAt: string | null; allDay: boolean; repeat: Repeat;
  placeName: string | null; notes: string | null; audience: string[] | null; remindMinutes: number | null;
  createdBy: Person; rsvps: { userId: string; status: "going" | "no" }[];
};
type Occ = { plan: Plan; at: Date };

const EMOJI = ["📅", "🎂", "🍕", "🏫", "🏥", "✈️", "🎉", "💍", "🏏", "🛒", "🙏", "🎬"];
const DAY = 864e5;

/* ---------------------------------------------------------------- time helpers */

const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const startOfWeek = (d: Date) => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const time = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
function dayTitle(d: Date, now: Date) {
  if (sameDay(d, now)) return "Today";
  if (sameDay(d, new Date(now.getTime() + DAY))) return "Tomorrow";
  return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
}
/**
 * A plan's icon. The 📅 emoji always shows "July 17" (World Emoji Day) on phones and Macs,
 * so plain plans get a little tile with their real date instead.
 */
function PlanMark({ emoji, date, size }: { emoji: string; date: Date; size: number }) {
  if (emoji !== "📅") return <>{emoji}</>;
  const w = size * 0.62;
  return (
    <span className="block overflow-hidden bg-white text-center" style={{ width: w, borderRadius: w * 0.2, boxShadow: "inset 0 0 0 1px rgba(22,32,27,.08)" }}>
      <span className="block bg-[#e0453f] font-bold text-white" style={{ fontSize: Math.round(size * 0.15), lineHeight: 1.35, letterSpacing: 0.5 }}>{date.toLocaleDateString("en-IN", { month: "short" }).toUpperCase()}</span>
      <span className="block font-bold text-[var(--ink)]" style={{ fontSize: Math.round(size * 0.3), lineHeight: `${Math.round(size * 0.38)}px` }}>{date.getDate()}</span>
    </span>
  );
}

const isCelebration = (p: Plan) => p.repeat === "yearly" && (p.emoji === "🎂" || p.emoji === "💍" || /birthday|anniversary|bday/i.test(p.title));
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export function occurrencesIn(plans: Plan[], from: Date, to: Date): Occ[] {
  return plans
    .flatMap((plan) => occurrences(new Date(plan.startsAt), plan.repeat, from, to, 40).map((at) => ({ plan, at })))
    .sort((a, b) => a.at.getTime() - b.at.getTime() || Number(b.plan.allDay) - Number(a.plan.allDay));
}

/* ---------------------------------------------------------------- today, on the map */

/** A slim line on the map: what the family has on today. */
/** "Riya's birthday" belongs to Riya: the member named in a celebration's title, if any. */
function whoseDay(p: Plan, members: CircleState["members"]) {
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return members.find((m) => [m.nickname, first(m.name)].some((n) => n && n.length > 1 && new RegExp(`\\b${esc(n)}\\b`, "i").test(p.title))) ?? null;
}

const startOfMonth = (d: Date) => { const x = startOfDay(d); x.setDate(1); return x; };
/** The Monday on or before the 1st, through six weeks: a full month grid. */
const monthGrid = (m: Date) => { const s = startOfWeek(startOfMonth(m)); return Array.from({ length: 42 }, (_, i) => new Date(s.getFullYear(), s.getMonth(), s.getDate() + i)); };

/** One day in the month grid: the date, a face or 🎂 for a celebration, dots for plans. */
function MonthCell({ d, inMonth, on, isToday, items, members, onPick }: { d: Date; inMonth: boolean; on: boolean; isToday: boolean; items: Occ[]; members: CircleState["members"]; onPick: () => void }) {
  const party = items.find((o) => isCelebration(o.plan));
  const who = party ? whoseDay(party.plan, members) : null;
  const rest = items.filter((o) => o !== party && o.plan.repeat !== "daily");
  return (
    <button type="button" onClick={onPick} aria-pressed={on} aria-label={`${d.toDateString()}${items.length ? `, ${items.map((o) => o.plan.title).join(", ")}` : ""}`} className="press relative flex h-[50px] flex-col items-center gap-1 rounded-[14px] pt-1.5" style={{ background: on ? "var(--brand)" : isToday ? "var(--brand-soft)" : party && inMonth ? "#fff1f4" : "transparent", color: on ? "#fff" : "var(--ink)", opacity: inMonth ? 1 : 0.35 }}>
      <span className="num text-[15px] font-semibold leading-none">{d.getDate()}</span>
      {party ? (
        who ? <span className="relative"><Avatar p={who} size={20} ring={on ? 1.5 : 0} /><span className="absolute -bottom-1 -right-1.5 text-[10px] leading-none">{party.plan.emoji}</span></span> : <span className="text-[16px] leading-none">{party.plan.emoji}</span>
      ) : (
        <span className="mt-1 flex h-1.5 gap-0.5">{rest.slice(0, 3).map((o, i) => <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: on ? "#fff" : "var(--brand)" }} />)}</span>
      )}
    </button>
  );
}

export function TodayStrip({ plans, onOpen }: { plans: Plan[] | null; onOpen: () => void }) {
  const now = useNow(60_000);
  const today = useMemo(() => (plans ? occurrencesIn(plans, startOfDay(new Date(now)), new Date(startOfDay(new Date(now)).getTime() + DAY - 1)) : []), [plans, now]);
  if (!today.length) return null;
  const next = today.find((o) => o.plan.allDay || o.at.getTime() > now - 3600e3) ?? today[0];
  return (
    <button type="button" onClick={onOpen} className="press mx-2 mb-2 mt-1 flex w-[calc(100%-1rem)] items-center gap-3 rounded-[18px] bg-white p-3 text-left">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-[#eef3ff] text-[21px]"><PlanMark emoji={next.plan.emoji} date={next.at} size={40} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--faint)]">Today</span>
        <span className="block truncate text-[15px] font-semibold">{next.plan.title}<span className="font-normal text-[var(--soft)]"> · {next.plan.allDay ? "all day" : time(next.at)}</span></span>
      </span>
      {today.length > 1 && <span className="flex-none rounded-full bg-[var(--sunk)] px-2.5 py-1 text-[12.5px] font-semibold text-[var(--soft)]">+{today.length - 1}</span>}
    </button>
  );
}

/* ---------------------------------------------------------------- the plan sheet */

const REMIND_TIMED = [{ v: null, l: "None" }, { v: 0, l: "At the time" }, { v: 15, l: "15 min before" }, { v: 60, l: "1 hour before" }, { v: 1440, l: "1 day before" }];
const REMIND_DAY = [{ v: null, l: "None" }, { v: -480, l: "Morning of, 8 am" }, { v: 360, l: "Day before, 6 pm" }];
const REPEATS: { v: Repeat; l: string }[] = [{ v: "none", l: "Once" }, { v: "daily", l: "Every day" }, { v: "weekly", l: "Every week" }, { v: "monthly", l: "Every month" }, { v: "yearly", l: "Every year" }];

function PlanSheet({ open, onClose, state, me, plan, day, onSaved, preset, ritual, own }: { open: boolean; onClose: () => void; state: CircleState; me: Person; plan: Plan | null; day: Date; onSaved: () => void; preset?: string | null; ritual?: Ritual | null; own?: boolean }) {
  const say = useToast();
  const seed = !plan && ritual ? ritualStart(ritual) : null;
  const start = plan ? new Date(plan.startsAt) : seed ? seed.date : (() => { const d = new Date(day); const n = new Date(); d.setHours(Math.min(20, n.getHours() + 1), 0, 0, 0); return d; })();
  const birthday = !plan && (preset === "🎂" || preset === "💍");
  const [emoji, setEmoji] = useState(plan?.emoji ?? (seed ? ritual!.emoji : preset) ?? "📅");
  const [title, setTitle] = useState(plan?.title ?? (seed ? ritual!.title : ""));
  const [allDay, setAllDay] = useState(plan?.allDay ?? (seed ? seed.allDay : birthday));
  const [date, setDate] = useState(ymd(start));
  const [at, setAt] = useState(hm(start));
  const [repeat, setRepeat] = useState<Repeat>(plan?.repeat ?? (seed ? ritual!.repeat : own ? "weekly" : birthday ? "yearly" : "none"));
  const [where, setWhere] = useState(plan?.placeName ?? "");
  const [who, setWho] = useState<string[] | null>(plan?.audience ?? null);
  const [remind, setRemind] = useState<number | null>(plan ? plan.remindMinutes : seed ? ritual!.remind : birthday ? -480 : 60);
  const [notes, setNotes] = useState(plan?.notes ?? (seed ? ritual!.how : ""));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const emojis = EMOJI.includes(emoji) ? EMOJI : [emoji, ...EMOJI];
  const others = state.members.filter((m) => m.id !== me.id);
  const mine = !plan || plan.createdBy.id === me.id || state.role === "admin";

  const pickEmoji = (e: string) => {
    setEmoji(e);
    // A birthday or anniversary is all day and comes round every year.
    if (e === "🎂" || e === "💍") { setAllDay(true); setRepeat("yearly"); setRemind(-480); }
  };
  const save = async () => {
    setBusy(true); setErr(null);
    const [y, mo, d] = date.split("-").map(Number);
    const [h, mi] = at.split(":").map(Number);
    const s = allDay ? new Date(y, mo - 1, d, 0, 0, 0) : new Date(y, mo - 1, d, h, mi, 0);
    const payload = { title, emoji, startsAt: s.toISOString(), endsAt: null, allDay, repeat, placeName: where, notes, audience: who, remindMinutes: remind };
    try {
      if (plan) await api(`/api/events/${plan.id}`, { method: "PATCH", body: payload });
      else await api(`/api/circles/${state.circle.id}/events`, { body: payload });
      say(plan ? "Plan updated" : `${emoji} Added. ${who ? "They'll" : "Everyone will"} get a heads-up`);
      onSaved(); onClose();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const del = async () => {
    if (!plan) return;
    if (!sure) { setSure(true); return; }
    await api(`/api/events/${plan.id}`, { method: "DELETE" }).catch(() => {});
    say("Plan deleted"); onSaved(); onClose();
  };
  const reminders = allDay ? REMIND_DAY : REMIND_TIMED;
  const chip = (on: boolean) => ({ background: on ? "var(--brand)" : "var(--card)", color: on ? "#fff" : "var(--ink)" });

  return (
    <Sheet open={open} onClose={onClose} title={plan ? (mine ? "Edit plan" : "Plan") : seed || own ? "New ritual" : "New plan"}>
      {seed && <p className="mb-3 rounded-[16px] bg-[var(--brand-soft)] px-3.5 py-2.5 text-[14px] leading-snug text-[var(--brand-ink)]"><b>{ritual!.why}</b> Change anything below to make it yours.</p>}
      {own && <p className="mb-3 rounded-[16px] bg-[var(--brand-soft)] px-3.5 py-2.5 text-[14px] leading-snug text-[var(--brand-ink)]"><b>Your own ritual.</b> Give it a name, a day and a time. It repeats every week unless you change it.</p>}
      <div className="scroll -mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1">
        {emojis.map((e) => <button key={e} type="button" disabled={!mine} aria-label={`Use ${e}`} onClick={() => pickEmoji(e)} className="grid h-11 w-11 flex-none place-items-center rounded-[14px] text-[22px]" style={{ background: e === emoji ? "var(--brand-soft)" : "var(--card)", boxShadow: e === emoji ? "inset 0 0 0 2px var(--brand)" : "none" }}><PlanMark emoji={e} date={new Date(`${date}T00:00`)} size={44} /></button>)}
      </div>
      <input aria-label="What's the plan?" disabled={!mine} className="field mt-3 text-[18px] font-semibold" placeholder={own ? "Sunday chai with Nani, Friday prayers…" : emoji === "🎂" ? "Riya's birthday" : emoji === "💍" ? "Amma & Nanna's anniversary" : "Pizza night, PTM, Dadi's check-up…"} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="block"><span className="mb-1 block px-1 text-[12.5px] font-semibold text-[var(--faint)]">Date</span><input type="date" aria-label="Date" disabled={!mine} value={date} onChange={(e) => setDate(e.target.value)} className="field min-h-[48px] px-3 text-[16px]" /></label>
        <label className="block"><span className="mb-1 block px-1 text-[12.5px] font-semibold text-[var(--faint)]">Time</span>
          {allDay ? <span className="field grid min-h-[48px] place-items-center text-[15px] text-[var(--soft)]">All day</span> : <input type="time" aria-label="Time" disabled={!mine} value={at} onChange={(e) => setAt(e.target.value)} className="field min-h-[48px] px-3 text-[16px]" />}
        </label>
      </div>
      {mine && <button type="button" onClick={() => { setAllDay(!allDay); setRemind(!allDay ? -480 : 60); }} className="mt-2 px-1 text-[14px] font-semibold text-[var(--brand)]">{allDay ? "Set a time instead" : "Make it all day"}</button>}

      <p className="mb-1.5 mt-4 flex items-center gap-1.5 px-1 text-[12.5px] font-semibold text-[var(--faint)]"><RepeatIcon size={13} />Repeats</p>
      <div className="flex flex-wrap gap-1.5">{REPEATS.map((r) => <button key={r.v} type="button" disabled={!mine} onClick={() => setRepeat(r.v)} className="press rounded-full px-3.5 py-2 text-[14px] font-medium" style={chip(repeat === r.v)}>{r.l}</button>)}</div>

      <p className="mb-1.5 mt-4 flex items-center gap-1.5 px-1 text-[12.5px] font-semibold text-[var(--faint)]"><MapPin size={13} />Where</p>
      <input aria-label="Where" disabled={!mine} className="field min-h-[46px] text-[16px]" placeholder="Optional" value={where} maxLength={80} onChange={(e) => setWhere(e.target.value)} />
      {mine && state.places.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1.5">{state.places.map((pl) => <button key={pl.id} type="button" onClick={() => setWhere(pl.name)} className="press rounded-full bg-[var(--sunk)] px-3 py-1.5 text-[13.5px]">{PLACE_ICON[pl.kind]} {pl.name}</button>)}</div>}

      <p className="mb-1.5 mt-4 flex items-center gap-1.5 px-1 text-[12.5px] font-semibold text-[var(--faint)]"><Users size={13} />Who&apos;s it for</p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" disabled={!mine} onClick={() => setWho(null)} className="press rounded-full px-3.5 py-2 text-[14px] font-medium" style={chip(!who)}>Everyone</button>
        {others.map((m) => { const on = who?.includes(m.id); return (
          <button key={m.id} type="button" disabled={!mine} onClick={() => setWho((w) => { const n = w?.includes(m.id) ? w.filter((x) => x !== m.id) : [...(w ?? []), m.id]; return n.length ? n : null; })} className="press flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 text-[14px] font-medium" style={chip(Boolean(on))}><Avatar p={m} size={26} />{first(m.name)}</button>
        ); })}
      </div>

      <p className="mb-1.5 mt-4 flex items-center gap-1.5 px-1 text-[12.5px] font-semibold text-[var(--faint)]"><Bell size={13} />Remind</p>
      <div className="flex flex-wrap gap-1.5">{reminders.map((r) => <button key={String(r.v)} type="button" disabled={!mine} onClick={() => setRemind(r.v)} className="press rounded-full px-3.5 py-2 text-[14px] font-medium" style={chip(remind === r.v)}>{r.l}</button>)}</div>

      <textarea aria-label="Notes" disabled={!mine} rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional): bring the gift, carpool with Ravi…" className="mt-4 w-full resize-none rounded-[16px] border-[1.5px] border-[var(--line)] bg-white p-3.5 text-[15.5px] outline-none focus:border-[var(--brand)]" />
      {err && <p className="mt-2 text-[14px] text-[var(--sos)]">{err}</p>}
      {mine && <button type="button" disabled={!title.trim() || busy} onClick={save} className="btn btn-primary mt-4 w-full">{busy ? <Spinner size={18} light /> : plan ? "Save changes" : seed || own ? "Add ritual" : "Add to calendar"}</button>}
      {plan && mine && <button type="button" onClick={del} className="btn mt-2 w-full text-[var(--sos)]"><Trash2 size={17} />{sure ? "Tap again to delete" : "Delete plan"}</button>}
      {plan && !mine && <p className="mt-4 text-center text-[13.5px] text-[var(--faint)]">Added by {plan.createdBy.name}. Only they can change it.</p>}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- rituals: the full list */

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function ritualWhen(r: Ritual) {
  const t = r.time ? new Date(`2000-01-01T${r.time}`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "all day";
  if (r.repeat === "daily") return `Every day · ${t}`;
  if (r.repeat === "weekly") return `Every ${DAYS[r.weekday ?? 0]} · ${t}`;
  if (r.repeat === "monthly") return `Once a month, on a ${DAYS[r.weekday ?? 0]} · ${t}`;
  return `Every year, ${new Date(2000, (r.month ?? 1) - 1, r.day ?? 1).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${t}`;
}

function RitualLibrary({ open, onClose, onPick, onOwn }: { open: boolean; onClose: () => void; onPick: (r: Ritual) => void; onOwn: () => void }) {
  const [group, setGroup] = useState<RitualGroup | "all">("all");
  const groups = RITUAL_GROUPS.filter((g) => group === "all" || g.v === group);
  return (
    <Sheet open={open} onClose={onClose} title="Family rituals">
      <p className="-mt-1 px-1 text-[14.5px] leading-snug text-[var(--soft)]">Small things your family does together, again and again. Pick one and make it yours.</p>
      <div className="scroll -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5 pb-1">
        {[{ v: "all" as const, l: "All" }, ...RITUAL_GROUPS].map((g) => <button key={g.v} type="button" onClick={() => setGroup(g.v)} className="press flex-none rounded-full px-3.5 py-2 text-[14px] font-medium" style={{ background: group === g.v ? "var(--brand)" : "var(--card)", color: group === g.v ? "#fff" : "var(--ink)" }}>{g.l}</button>)}
      </div>
      <button type="button" onClick={onOwn} className="press mt-3 flex w-full items-center gap-3 rounded-[18px] border-[1.5px] border-dashed border-[var(--brand)] bg-white p-3 text-left">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-[var(--brand-soft)] text-[var(--brand)]"><Plus size={20} /></span>
        <span><b className="block text-[15.5px]">Make your own ritual</b><span className="text-[13.5px] text-[var(--soft)]">Something only your family does</span></span>
      </button>
      {groups.map((g) => (
        <section key={g.v} className="mt-4">
          <h3 className="mb-2 px-1 text-[13px] font-semibold text-[var(--faint)]">{g.l}</h3>
          <div className="space-y-2">
            {RITUALS.filter((r) => r.repeat === g.v).map((r) => (
              <button key={r.id} type="button" onClick={() => onPick(r)} className="press flex w-full items-start gap-3 rounded-[18px] bg-white p-3 text-left">
                <span className="grid h-11 w-11 flex-none place-items-center rounded-[14px] bg-[#eef3ff] text-[22px]">{r.emoji}</span>
                <span className="min-w-0 flex-1">
                  <b className="block text-[15.5px] leading-tight">{r.title}</b>
                  <span className="mt-0.5 block text-[13.5px] leading-snug text-[var(--soft)]">{r.why}</span>
                  <span className="mt-1 flex items-center gap-1 text-[12.5px] font-medium text-[var(--brand)]"><RepeatIcon size={12} />{ritualWhen(r)}</span>
                </span>
                <Plus size={18} className="mt-3 flex-none text-[var(--faint)]" />
              </button>
            ))}
          </div>
        </section>
      ))}
    </Sheet>
  );
}

/* ---------------------------------------------------------------- rituals: the first-time tour */

const TOUR_KEY = "fc_ritual_tour";

function RitualTour({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (r: Ritual | null) => void }) {
  const [step, setStep] = useState(0);
  const last = step === 2;
  return (
    <Sheet open={open} onClose={onClose} title="Family rituals">
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}>
          {step === 0 && (
            <div className="pt-2 text-center">
              <p className="text-[44px] leading-none">🪔 🍽️ 🎲</p>
              <h3 className="mt-4 text-[21px] font-semibold tracking-[-0.02em]">Families are built on small rituals</h3>
              <p className="mt-2 text-[15.5px] leading-relaxed text-[var(--soft)]">Sunday breakfast. A nightly call with the grandparents. Movie night on Fridays. Little things, done again and again, that everyone remembers.</p>
            </div>
          )}
          {step === 1 && (
            <div className="pt-1">
              <h3 className="text-center text-[21px] font-semibold tracking-[-0.02em]">FamCircle keeps them going</h3>
              <ol className="mt-4 space-y-3">
                {[
                  { e: "✨", t: "Tap + Ritual", d: "Choose from 27 ideas or make your own." },
                  { e: "🕖", t: "Make it yours", d: "Change the name, day, time and who it's for." },
                  { e: "🔔", t: "We'll remind everyone", d: "It sits in the calendar with your other plans. Tap \"I'm in\" each time." },
                ].map((x, i) => (
                  <li key={x.t} className="flex items-start gap-3 rounded-[18px] bg-white p-3.5">
                    <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-[var(--brand-soft)] text-[20px]">{x.e}</span>
                    <span><b className="block text-[15.5px]">{i + 1}. {x.t}</b><span className="text-[14px] text-[var(--soft)]">{x.d}</span></span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {step === 2 && (
            <div className="pt-1">
              <h3 className="text-center text-[21px] font-semibold tracking-[-0.02em]">Start with one</h3>
              <p className="mt-1 text-center text-[14.5px] text-[var(--soft)]">The ones families love most. You can change everything next.</p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {STARTER_RITUALS.map((r) => (
                  <button key={r.id} type="button" onClick={() => onPick(r)} className="press rounded-[18px] bg-white p-3 text-left">
                    <span className="text-[24px]">{r.emoji}</span>
                    <b className="mt-1 block text-[14.5px] leading-tight">{r.title}</b>
                    <span className="mt-0.5 block text-[12.5px] text-[var(--faint)]">{RITUAL_GROUPS.find((g) => g.v === r.repeat)?.l}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => onPick(null)} className="btn mt-3 w-full">See all rituals or make your own</button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      <div className="mt-5 flex items-center gap-3">
        <span className="flex flex-1 gap-1.5">{[0, 1, 2].map((i) => <span key={i} className="h-2 rounded-full transition-all" style={{ width: i === step ? 20 : 8, background: i === step ? "var(--brand)" : "var(--line)" }} />)}</span>
        {last ? <button type="button" onClick={onClose} className="btn px-5">Maybe later</button> : (
          <>
            <button type="button" onClick={onClose} className="px-2 text-[14.5px] font-semibold text-[var(--faint)]">Skip</button>
            <button type="button" onClick={() => setStep(step + 1)} className="btn btn-primary px-6">Next</button>
          </>
        )}
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- one plan in the agenda */

function PlanCard({ o, state, me, onOpen, onRsvp, onSurprise, now }: { o: Occ; state: CircleState; me: Person; onOpen: () => void; onRsvp: (s: "going" | "no" | null) => void; onSurprise: () => void; now: number }) {
  const p = o.plan;
  const mine = p.rsvps.find((r) => r.userId === me.id)?.status ?? null;
  const going = p.rsvps.filter((r) => r.status === "going").map((r) => state.members.find((m) => m.id === r.userId)).filter(Boolean) as CircleState["members"];
  const past = !p.allDay && o.at.getTime() < now - 3600e3;
  const celebrate = isCelebration(p) && o.at.getTime() > now - DAY;
  const forWho = p.audience ? p.audience.map((id) => first(state.members.find((m) => m.id === id)?.name)).join(", ") : null;
  return (
    <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: past ? 0.55 : 1, y: 0 }} onClick={onOpen} className="cursor-pointer rounded-[22px] bg-white p-3.5">
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 flex-none place-items-center rounded-[16px] text-[24px]" style={{ background: celebrate ? "linear-gradient(135deg,#ffe1c4,#ffd0dc)" : "#eef3ff" }}><PlanMark emoji={p.emoji} date={o.at} size={48} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[16.5px] font-semibold leading-snug">{p.title}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13.5px] text-[var(--soft)]">
            <span className="num font-medium text-[var(--ink)]">{p.allDay ? "All day" : time(o.at)}</span>
            {p.placeName && <span className="flex items-center gap-1"><MapPin size={12} />{p.placeName}</span>}
            {p.repeat !== "none" && <span className="flex items-center gap-1"><RepeatIcon size={12} />{REPEATS.find((r) => r.v === p.repeat)?.l.replace("Every ", "")}</span>}
            {forWho && <span className="flex items-center gap-1"><Lock size={11} />{forWho}</span>}
          </p>
          {p.notes && <p className="mt-1 line-clamp-2 text-[13.5px] text-[var(--soft)]">{p.notes}</p>}
        </div>
      </div>
      {!past && (
        <div className="mt-3 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {celebrate ? (
            <button type="button" onClick={onSurprise} className="press flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold text-white" style={{ background: "linear-gradient(135deg,#f6a26b,#e0577a)" }}>🎁 Leave a surprise</button>
          ) : (
            <>
              <button type="button" onClick={() => onRsvp(mine === "going" ? null : "going")} aria-pressed={mine === "going"} className="press min-h-[38px] rounded-full px-3.5 text-[14px] font-semibold" style={{ background: mine === "going" ? "var(--brand)" : "var(--brand-soft)", color: mine === "going" ? "#fff" : "var(--brand-ink)" }}>{mine === "going" ? "You're in ✓" : "I'm in"}</button>
              <button type="button" onClick={() => onRsvp(mine === "no" ? null : "no")} aria-pressed={mine === "no"} className="press min-h-[38px] rounded-full px-3.5 text-[14px] font-medium" style={{ background: mine === "no" ? "var(--ink)" : "var(--sunk)", color: mine === "no" ? "#fff" : "var(--soft)" }}>{mine === "no" ? "Can't make it" : "Can't"}</button>
            </>
          )}
          <span className="flex-1" />
          {going.length > 0 && <span className="flex items-center gap-1.5 text-[12.5px] text-[var(--soft)]"><span className="flex -space-x-1.5">{going.slice(0, 4).map((m) => <Avatar key={m.id} p={m} size={22} ring={2} />)}</span>{going.length} in</span>}
        </div>
      )}
    </motion.article>
  );
}

/* ---------------------------------------------------------------- the tab */

export function CalendarTab({ state, me, plans, refresh, bell, focusEvent, onFocused, onSurprise }: {
  state: CircleState; me: Person; plans: Plan[] | null; refresh: () => void; bell?: React.ReactNode;
  focusEvent?: string | null; onFocused?: () => void; onSurprise: (when: Date, plan: Plan) => void;
}) {
  const now = useNow(60_000);
  const today = startOfDay(new Date(now));
  const [week, setWeek] = useState(() => startOfWeek(new Date()));
  const [day, setDay] = useState<Date>(() => startOfDay(new Date()));
  // Week by default; Month for the whole picture, with everyone's birthdays on it.
  const [view, setView] = useState<"week" | "month">("week");
  const [monthAt, setMonthAt] = useState(() => startOfMonth(new Date()));
  const [edit, setEdit] = useState<{ plan: Plan | null; n: number; preset?: string; ritual?: Ritual | null; own?: boolean } | null>(null);
  const [library, setLibrary] = useState(false);
  const say = useToast();

  // The first time someone opens the calendar, show what rituals are.
  const [tour, setTour] = useState<number | null>(null);
  useEffect(() => {
    let seen = "1";
    try { seen = localStorage.getItem(TOUR_KEY) ?? ""; } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!seen) setTour(Date.now());
  }, []);
  const closeTour = () => { setTour(null); try { localStorage.setItem(TOUR_KEY, "1"); } catch {} };
  // From the tour: a starter opens ready to add; "see all" opens the full list.
  const pickRitual = (r: Ritual | null) => { closeTour(); setTimeout(() => (r ? setEdit({ plan: null, n: Date.now(), ritual: r }) : setLibrary(true)), 250); };
  const fromLibrary = (e: { ritual?: Ritual; own?: boolean }) => { setLibrary(false); setTimeout(() => setEdit({ plan: null, n: Date.now(), ...e }), 250); };

  // Opened from a notification: show that plan.
  const [handled, setHandled] = useState<string | null>(null);
  if (focusEvent && plans && handled !== focusEvent) {
    const p = plans.find((x) => x.id === focusEvent);
    setHandled(focusEvent);
    if (p) setEdit({ plan: p, n: now });
    onFocused?.();
  }

  const weekDays = Array.from({ length: 7 }, (_, i) => new Date(week.getTime() + i * DAY));
  const weekOcc = useMemo(() => (plans ? occurrencesIn(plans, week, new Date(week.getTime() + 7 * DAY - 1)) : []), [plans, week]);
  const grid = useMemo(() => monthGrid(monthAt), [monthAt]);
  const monthOcc = useMemo(() => (plans && view === "month" ? occurrencesIn(plans, grid[0], new Date(grid[41].getTime() + DAY - 1)) : []), [plans, grid, view]);
  const shiftMonth = (n: number) => setMonthAt(new Date(monthAt.getFullYear(), monthAt.getMonth() + n, 1));
  const switchTo = (v: "week" | "month") => { if (v === "month") setMonthAt(startOfMonth(day)); else setWeek(startOfWeek(day)); setView(v); };
  // The agenda: from the chosen day, five weeks ahead.
  // A daily ritual shows once (its next time), so it doesn't bury everything else.
  const agenda = useMemo(() => {
    if (!plans) return [];
    const seen = new Set<string>();
    return occurrencesIn(plans, day, new Date(day.getTime() + 35 * DAY)).filter((o) => o.plan.repeat !== "daily" || (!seen.has(o.plan.id) && seen.add(o.plan.id)));
  }, [plans, day]);
  const groups: { d: Date; items: Occ[] }[] = [];
  for (const o of agenda) {
    const d = startOfDay(o.at);
    if (groups.at(-1) && sameDay(groups.at(-1)!.d, d)) groups.at(-1)!.items.push(o);
    else groups.push({ d, items: [o] });
  }

  const rsvp = async (p: Plan, s: "going" | "no" | null) => {
    navigator.vibrate?.(8);
    await api(`/api/events/${p.id}/rsvp`, { body: { status: s } }).catch((e) => say(e.message));
    refresh();
  };
  const onThisPage = view === "month" ? sameDay(monthAt, startOfMonth(new Date(now))) : sameDay(week, startOfWeek(new Date(now)));
  // Short ("Jan 2027") when the Today button needs the room.
  const month = (view === "month" ? monthAt : week).toLocaleDateString("en-IN", { month: onThisPage ? "long" : "short", year: "numeric" });

  return (
    <div className="relative h-full">
      <div className="scroll h-full">
        <header className={`${view === "week" ? "sticky top-0" : "relative"} z-20 border-b border-[var(--line)]/70 bg-[var(--bg)]/92 backdrop-blur-md`}>
          <div className="mx-auto flex max-w-[620px] items-center gap-3 px-5 pt-[max(env(safe-area-inset-top),14px)]">
            <div className="min-w-0 flex-1">
              <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.03em]">Calendar</h1>
              <p className="truncate text-[13.5px] text-[var(--soft)]">{state.circle.emoji} {state.circle.name} · plans, rituals, birthdays</p>
            </div>
            <button type="button" aria-label="Rituals" onClick={() => setLibrary(true)} className="press flex min-h-[44px] flex-none items-center gap-1.5 rounded-full bg-[var(--brand)] pl-3 pr-4 text-[15px] font-semibold text-white shadow-[0_10px_22px_-10px_rgba(29,90,69,.8)]"><Sparkles size={16} />Rituals</button>
            {bell}
          </div>
          {/* the week */}
          <div className="mx-auto max-w-[620px] px-3 pb-3 pt-2">
            <div className="flex items-center justify-between gap-2 px-2">
              <span className="truncate text-[14.5px] font-semibold">{month}</span>
              <span className="flex flex-none items-center gap-1">
                {!onThisPage && <button type="button" onClick={() => { setWeek(startOfWeek(new Date())); setMonthAt(startOfMonth(new Date())); setDay(today); }} className="press rounded-full bg-[var(--brand-soft)] px-3 py-1 text-[13px] font-semibold text-[var(--brand-ink)]">Today</button>}
                <span className="flex rounded-full bg-[var(--sunk)] p-0.5" role="tablist" aria-label="Calendar view">
                  {(["week", "month"] as const).map((v) => (
                    <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => switchTo(v)} className="relative rounded-full px-3 py-1 text-[13px] font-semibold" style={{ color: view === v ? "var(--ink)" : "var(--soft)" }}>
                      {view === v && <motion.span layoutId="calview" className="absolute inset-0 rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,.12)]" transition={spring} />}
                      <span className="relative">{v === "week" ? "Week" : "Month"}</span>
                    </button>
                  ))}
                </span>
                <button type="button" aria-label={view === "month" ? "Previous month" : "Previous week"} onClick={() => { if (view === "month") return shiftMonth(-1); const w = new Date(week.getTime() - 7 * DAY); setWeek(w); setDay(w < today && today < new Date(w.getTime() + 7 * DAY) ? today : w); }} className="press grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--sunk)]"><ChevronLeft size={19} /></button>
                <button type="button" aria-label={view === "month" ? "Next month" : "Next week"} onClick={() => { if (view === "month") return shiftMonth(1); const w = new Date(week.getTime() + 7 * DAY); setWeek(w); setDay(w); }} className="press grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--sunk)]"><ChevronRight size={19} /></button>
              </span>
            </div>
            {view === "month" ? (
              <motion.div key={monthAt.toISOString()} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={spring} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25} onDragEnd={(_, i) => { if (i.offset.x < -50) shiftMonth(1); else if (i.offset.x > 50) shiftMonth(-1); }} className="mt-1.5">
                <div className="grid grid-cols-7 gap-1 pb-1">{["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((w) => <span key={w} className="text-center text-[11.5px] font-semibold uppercase text-[var(--faint)]">{w}</span>)}</div>
                <div className="grid grid-cols-7 gap-1">
                  {grid.map((d) => (
                    <MonthCell key={d.toISOString()} d={d} inMonth={d.getMonth() === monthAt.getMonth()} on={sameDay(d, day)} isToday={sameDay(d, today)} items={monthOcc.filter((o) => sameDay(o.at, d))} members={state.members} onPick={() => { setDay(d); setWeek(startOfWeek(d)); if (d.getMonth() !== monthAt.getMonth()) setMonthAt(startOfMonth(d)); }} />
                  ))}
                </div>
              </motion.div>
            ) : (
            <motion.div key={week.toISOString()} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={spring} drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25} onDragEnd={(_, i) => { if (i.offset.x < -50) { const w = new Date(week.getTime() + 7 * DAY); setWeek(w); setDay(w); } else if (i.offset.x > 50) { const w = new Date(week.getTime() - 7 * DAY); setWeek(w); setDay(w); } }} className="mt-1.5 grid grid-cols-7 gap-1">
              {weekDays.map((d) => {
                const on = sameDay(d, day), isToday = sameDay(d, today);
                const has = weekOcc.filter((o) => sameDay(o.at, d) && o.plan.repeat !== "daily");
                return (
                  <button key={d.toISOString()} type="button" onClick={() => setDay(d)} aria-pressed={on} aria-label={d.toDateString()} className="press flex flex-col items-center gap-0.5 rounded-[16px] py-2" style={{ background: on ? "var(--brand)" : isToday ? "var(--brand-soft)" : "transparent", color: on ? "#fff" : "var(--ink)" }}>
                    <span className="text-[11.5px] font-semibold uppercase opacity-70">{d.toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2)}</span>
                    <span className="num text-[17px] font-semibold">{d.getDate()}</span>
                    <span className="flex h-1.5 gap-0.5">{has.slice(0, 3).map((o, i) => <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: on ? "#fff" : isCelebration(o.plan) ? "#e0577a" : "var(--brand)" }} />)}</span>
                  </button>
                );
              })}
            </motion.div>
            )}
          </div>
        </header>

        <div className="mx-auto max-w-[620px] px-3 pb-32 pt-3">
          {!plans && <div className="grid place-items-center py-16"><Spinner /></div>}
          {plans && groups.length === 0 && (
            <div className="px-6 pt-10 text-center">
              <p className="text-[40px]">🗓️</p>
              <p className="mt-2 text-[17px] font-semibold">Nothing planned yet</p>
              <p className="mt-1 text-[14.5px] leading-snug text-[var(--soft)]">Birthdays, school events, family rituals, doctor visits. Everyone sees them and gets a reminder.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => setLibrary(true)} className="press rounded-full bg-[var(--brand)] px-4 py-2.5 text-[14.5px] font-medium text-white">🪔 Start a family ritual</button>
                {[{ e: "🎂", t: "Add a birthday" }, { e: "🏫", t: "School event" }].map((x) => (
                  <button key={x.t} type="button" onClick={() => setEdit({ plan: null, n: now, preset: x.e })} className="press rounded-full bg-white px-4 py-2.5 text-[14.5px] font-medium">{x.e} {x.t}</button>
                ))}
              </div>
            </div>
          )}
          {groups.map((g) => (
            <section key={g.d.toISOString()} className="mt-4 first:mt-1">
              <h2 className="mb-2 px-2 text-[13px] font-semibold" style={{ color: sameDay(g.d, today) ? "var(--brand)" : "var(--faint)" }}>{dayTitle(g.d, new Date(now))}</h2>
              <div className="space-y-2.5">
                {g.items.map((o) => (
                  <PlanCard key={`${o.plan.id}-${o.at.getTime()}`} o={o} state={state} me={me} now={now} onOpen={() => setEdit({ plan: o.plan, n: Date.now() })} onRsvp={(s) => rsvp(o.plan, s)} onSurprise={() => onSurprise(o.at, o.plan)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      <AnimatePresence>
        <motion.div key="add" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring} className="absolute bottom-5 right-5 z-20">
          <button type="button" aria-label="New plan" onClick={() => setEdit({ plan: null, n: Date.now() })} className="press flex min-h-[54px] items-center gap-2 rounded-full bg-[var(--brand)] pl-4 pr-5 text-[16px] font-semibold text-white shadow-[0_14px_30px_-12px_rgba(29,90,69,.8)]"><Plus size={21} />Plan</button>
        </motion.div>
      </AnimatePresence>

      <PlanSheet key={edit?.n ?? 0} open={Boolean(edit)} onClose={() => setEdit(null)} state={state} me={me} plan={edit?.plan ?? null} day={day} onSaved={refresh} preset={edit?.preset ?? null} ritual={edit?.ritual ?? null} own={edit?.own} />
      <RitualLibrary open={library} onClose={() => setLibrary(false)} onPick={(r) => fromLibrary({ ritual: r })} onOwn={() => fromLibrary({ own: true })} />
      <RitualTour key={tour ?? 0} open={tour !== null} onClose={closeTour} onPick={pickRitual} />
    </div>
  );
}
