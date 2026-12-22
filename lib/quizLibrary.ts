/**
 * Ready-made questions for Make a quiz, by topic. Each comes with suggested
 * answers; whoever makes the quiz can change them and marks the right one
 * (for "about me" questions, only they know it). Family-safe throughout.
 */
import { COUPLE, FAMILY } from "./gameQuestions";

export type LibItem = { text: string; options: string[] };
export type Topic = { id: string; title: string; emoji: string; items: LibItem[] };

const q = (text: string, ...options: string[]): LibItem => ({ text, options });

const ABOUT_ME: LibItem[] = [
  q("My favourite sweet?", "Gulab jamun", "Rasmalai", "Jalebi", "Mysore pak"),
  q("What do I order first at a restaurant?", "Starters", "Soup", "Straight to the main course", "Dessert first 😄"),
  q("My comfort food on a bad day?", "Curd rice", "Maggi", "Biryani", "Chocolate"),
  q("My favourite colour?", "Blue", "Red", "Green", "Black"),
  q("What do I do first after waking up?", "Check my phone", "Drink water or tea", "Exercise", "Snooze the alarm"),
  q("My dream holiday?", "Mountains", "Beach", "A big city abroad", "A quiet village"),
  q("My favourite season?", "Summer", "Monsoon", "Winter", "Spring"),
  q("What's my go-to drink?", "Chai", "Filter coffee", "Buttermilk", "Juice"),
  q("Which superpower would I pick?", "Fly", "Be invisible", "Read minds", "Teleport"),
  q("What scares me the most?", "Heights", "Lizards and cockroaches", "The dark", "Exams or interviews"),
  q("My favourite way to relax?", "Music", "A nap", "A movie or series", "A walk"),
  q("What would I buy with a surprise ₹10,000?", "Clothes", "Gadgets", "A trip", "Save it"),
  q("My favourite festival?", "Diwali", "Sankranti", "Holi", "Christmas or New Year"),
  q("What am I most likely to be doing on a Sunday afternoon?", "Sleeping", "Cooking", "Out with friends", "Watching TV"),
  q("My favourite subject in school?", "Maths", "Science", "Languages", "Sports period 😄"),
  q("Which pet would I choose?", "Dog", "Cat", "Fish", "No pets, thanks"),
  q("Morning person or night owl?", "Morning person", "Night owl", "Depends on the day"),
  q("My most-used app?", "WhatsApp", "YouTube", "Instagram", "Something else"),
  q("What do I always carry in my bag?", "Water bottle", "Snacks", "Charger", "Too many things"),
  q("If I could live anywhere, where?", "Right here", "Another Indian city", "Abroad", "The hills"),
];

const FOOD: LibItem[] = [
  q("Best biryani in the family's opinion?", "Hyderabadi", "Lucknowi", "Kolkata", "Homemade"),
  q("Who makes the best chai at home?", "Amma", "Nanna", "Me", "Nobody, we order out 😄"),
  q("Favourite breakfast at home?", "Idli", "Dosa", "Poha or upma", "Paratha"),
  q("Favourite street food?", "Pani puri", "Mirchi bajji", "Samosa", "Momos"),
  q("Pick a pickle!", "Mango", "Lemon", "Gongura", "Mixed vegetable"),
  q("Sunday special at home?", "Biryani", "Chicken curry", "Pulihora", "Puri and aloo"),
  q("Best snack with evening tea?", "Biscuits", "Murukku", "Pakodas", "Samosa"),
  q("Favourite fruit?", "Mango", "Banana", "Grapes", "Watermelon"),
];

const MOVIES: LibItem[] = [
  q("Family movie night pick?", "Comedy", "Action", "Family drama", "Animated"),
  q("Old songs or new songs on a long drive?", "Old songs", "New songs", "Devotional", "Podcasts"),
  q("Which film could the family watch again and again?", "A comedy classic", "A big action film", "A mythological film", "An animated film"),
  q("Theatre snack?", "Popcorn", "Samosa", "Cold drink", "Nothing, just the movie"),
  q("Best singer to sing along with?", "Old classics", "Latest film songs", "Devotional", "English pop"),
];

const CHILDHOOD: LibItem[] = [
  q("Favourite childhood game?", "Cricket", "Hide and seek", "Carrom", "Ludo"),
  q("Favourite cartoon growing up?", "Tom and Jerry", "Chhota Bheem", "Doraemon", "Jungle Book"),
  q("What did I want to be as a child?", "Doctor", "Pilot", "Teacher", "Cricketer"),
  q("Best summer holiday memory?", "Grandparents' house", "Mango season", "A trip", "Lazy days at home"),
  q("Favourite school-time snack?", "Biscuits", "Chips", "Ice candy", "Home-made tiffin"),
];

const TRAVEL: LibItem[] = [
  q("Best family trip so far?", "Beach trip", "Hill station", "Temple visit", "Abroad"),
  q("Train or road trip?", "Train", "Road trip", "Flight, please"),
  q("Next family trip should be to…", "Goa", "Kashmir", "Kerala", "Abroad"),
  q("Who packs the most on a trip?", "Amma", "Nanna", "The kids", "Me"),
  q("Best part of a trip?", "The food", "The journey", "The photos", "Doing nothing"),
];

/** Topics for Make a quiz. "This or that" and "For couples" reuse Today's Game picks. */
export const TOPICS: Topic[] = [
  { id: "about-me", title: "About me", emoji: "🙋", items: ABOUT_ME },
  { id: "food", title: "Food", emoji: "🍛", items: FOOD },
  { id: "movies", title: "Movies & music", emoji: "🎬", items: MOVIES },
  { id: "childhood", title: "Childhood", emoji: "🧸", items: CHILDHOOD },
  { id: "travel", title: "Travel", emoji: "✈️", items: TRAVEL },
  { id: "this-or-that", title: "This or that", emoji: "🤔", items: FAMILY.filter((x) => x.kind === "pick").map((x) => q(x.text, ...(x.options ?? []).slice(0, 4))) },
  { id: "couples", title: "For couples", emoji: "💛", items: COUPLE.filter((x) => x.kind === "pick").map((x) => q(x.text, ...(x.options ?? []).slice(0, 4))) },
];
