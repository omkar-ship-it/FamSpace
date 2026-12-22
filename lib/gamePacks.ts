/**
 * Ready-made games: festival packs. A question with `answer` has a right
 * answer (scored); the rest are for fun (who picked what). Family-safe.
 */
import type { GameQ } from "./db/schema";

export type Pack = { id: string; title: string; emoji: string; blurb: string; questions: GameQ[] };

const pick = (text: string, options: string[], answer?: number): GameQ => ({ text, kind: "pick", options, ...(answer !== undefined ? { answer } : {}) });
const who = (text: string): GameQ => ({ text, kind: "who" });
const say = (text: string): GameQ => ({ text, kind: "say" });

export const PACKS: Pack[] = [
  {
    id: "new-year",
    title: "New Year pack",
    emoji: "🎆",
    blurb: "10 questions to ring in the new year together",
    questions: [
      pick("Best way to welcome the new year?", ["Midnight countdown 🎉", "Fast asleep by 10 😴", "Temple visit in the morning 🙏", "Party with friends 🥳"]),
      who("Who's most likely to keep their New Year resolution?"),
      say("Your one resolution for the new year?"),
      pick("Which country is among the first to welcome the new year?", ["Kiribati", "India", "United Kingdom", "Brazil"], 0),
      who("Who's most likely to be asleep before midnight?"),
      pick("New Year's Eve dinner?", ["Biryani", "Pizza party", "Home-cooked feast", "Cake and only cake 🎂"]),
      say("Best moment of this past year, in a few words?"),
      pick("In India, the Gregorian new year falls in which month?", ["January", "March", "April", "October"], 0),
      who("Who's most likely to send the first \"Happy New Year\" message?"),
      pick("This year, our family should…", ["Travel somewhere new ✈️", "Eat together more often 🍲", "Learn something new together 📚", "Have a weekly game night 🎲"]),
    ],
  },
];

export const packById = (id: string) => PACKS.find((p) => p.id === id) ?? null;
