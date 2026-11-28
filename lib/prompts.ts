/**
 * One small question a day, the same for the whole circle. Families don't
 * post into a blank box; they answer a question from someone they love.
 */
const PROMPTS = [
  "What made you smile today?",
  "What did you eat that was worth telling us about?",
  "Show us the view from where you are.",
  "What's one thing you're looking forward to this week?",
  "What's something you learned today?",
  "Who did you talk to today that made your day better?",
  "What's the best thing that happened since breakfast?",
  "What are you grateful for right now?",
  "What song is stuck in your head?",
  "Show us something that made you think of the family.",
  "What was the hardest part of today?",
  "What's on your desk, table or lap right now?",
  "If today had a title, what would it be?",
  "What's a small win from today?",
];

/** The day's question, by the date in India. */
export function todaysPrompt(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const day = Math.floor(ist.getTime() / 864e5);
  return PROMPTS[day % PROMPTS.length];
}
