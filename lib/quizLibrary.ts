/**
 * Ready-made questions for Make a quiz, by topic. Each comes with suggested
 * answers; whoever makes the quiz can change them and marks the right one
 * (for "about me" questions, only they know it). Family-safe throughout.
 */
import { COUPLE, FAMILY } from "./gameQuestions";

export type LibItem = { text: string; options: string[] };
/** `couple`: only offered in a circle set to Couple with exactly two people. */
export type Topic = { id: string; title: string; emoji: string; items: LibItem[]; couple?: boolean };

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
];

// ---- Couples (couple circles only). Inspired by common relationship-coaching
// themes (knowing each other, appreciation, love languages, dreams, our story).
// Original wording. Your partner guesses; you mark the true answer.
const KNOW_ME: LibItem[] = [
  q("What's stressing me most these days?", "Work", "Family", "Health", "Money"),
  q("What am I most looking forward to this month?", "A trip or outing", "Time off", "A family event", "Something at work"),
  q("Who have I been talking to most lately?", "A close friend", "My parents", "A sibling", "A colleague"),
  q("What would I do with a free Saturday, all to myself?", "Sleep in", "Meet friends", "A hobby", "Catch up on shows"),
  q("What's my biggest goal right now?", "Health", "Career", "Saving money", "Learning something new"),
  q("Which song have I had on repeat?", "An old romantic song", "A new film song", "Something devotional", "An English song"),
  q("What drains my energy the most?", "Crowds", "Long calls", "Rushing around", "Arguments"),
  q("What recharges me fastest?", "Sleep", "Music", "Time outdoors", "Time with you"),
  q("Which small worry keeps coming back for me?", "Health of the family", "Work pressure", "Finances", "Being on time"),
  q("What's my secret comfort when I'm low?", "A favourite snack", "A call with someone close", "A long shower", "A nap"),
  q("What would my perfect birthday be?", "A surprise party", "A quiet dinner", "A trip", "A day with family"),
  q("What do I wish I had more time for?", "Reading", "Exercise", "Friends", "Rest"),
  q("What's a skill I'd love to learn?", "Cooking something new", "An instrument", "A language", "Swimming or driving"),
  q("What am I proudest of this year?", "Something at work", "A health change", "Something for the family", "A personal goal"),
  q("What would I rather never do again?", "Pack for a move", "Sit an exam", "Wait in a long queue", "Get up at 5 am"),
];
const LOVE_LANG: LibItem[] = [
  q("What makes me feel most loved?", "Kind words", "Time together", "Help with things", "A hug or a hand to hold"),
  q("Which surprise would I love most?", "A handwritten note", "A day planned for me", "A chore done for me", "A thoughtful little gift"),
  q("When I've had a hard day, what helps most?", "Talk it out", "A hug, no words", "Space for a while", "Food and a movie"),
  q("How do I most like to be thanked?", "Said out loud", "A message later", "A hug", "A small treat"),
  q("What makes me feel most appreciated?", "When you notice my effort", "When you share the load", "When you make time for me", "When you tell others about me"),
  q("Which do I value more on a busy day?", "A quick call", "A sweet text", "Help with dinner", "A hug at the door"),
  q("What would I pick for our evening?", "A long chat", "A walk together", "Cooking together", "Cuddling up with a show"),
  q("When I'm upset, what do I want first?", "To be heard", "A solution", "A hug", "A little time"),
  q("Which small gesture means the most to me?", "A cup of tea made for me", "A message asking how I am", "A forehead kiss", "Remembering something I said"),
  q("What makes me feel safe?", "Knowing you're there", "Honest talks", "A calm home", "Plans we make together"),
  q("What's the best compliment for me?", "On how I look", "On how I think", "On how I care for others", "On what I've achieved"),
  q("How do I show love most often?", "Doing things for you", "Saying it", "Spending time", "Little gifts"),
  q("Which date would I enjoy most?", "Dinner somewhere new", "A sunset walk", "A movie night in", "Street food tour"),
  q("What do I need more of from you?", "Time", "Help", "Words", "Hugs"),
  q("Which do I treasure more?", "A memory we made", "A gift you chose", "A note you wrote", "A day you planned"),
];
const OUR_STORY: LibItem[] = [
  q("Where did we first meet?", "Family arranged it", "At work or college", "Through friends", "Somewhere unexpected"),
  q("What did I notice first about you?", "Your smile", "Your eyes", "How you talked", "How you made me laugh"),
  q("What was our first outing?", "Coffee", "A movie", "A family function", "A walk"),
  q("Which memory of us do I treasure most?", "Our first meeting", "Our wedding day", "A favourite trip", "An ordinary happy day"),
  q("When did I know you were the one?", "Right away", "After a few meetings", "During a hard time", "On our first trip"),
  q("What was the funniest moment of our early days?", "A misunderstanding", "A cooking disaster", "Getting lost", "Something a relative said"),
  q("Which of our trips do I love most?", "Our first trip", "A beach trip", "A hill trip", "A pilgrimage"),
  q("What's my favourite photo of us?", "Wedding photo", "A holiday selfie", "A candid at home", "A festival photo"),
  q("Which song reminds me of us?", "A film love song", "Our wedding song", "A song from a trip", "A silly song we sing"),
  q("What did I worry about before marriage?", "Living with in-laws", "Moving cities", "Cooking every day", "Nothing, I was sure"),
  q("Which year of us has been the happiest for me?", "The first year", "The last year", "A year with a big milestone", "Every year, honestly"),
  q("What's our best team moment?", "Moving homes", "Handling a family event", "Getting through a hard time", "Planning a trip"),
  q("What do I love most about our routine?", "Morning chai", "Dinner together", "Our night chats", "Weekend outings"),
  q("Which festival do I most love celebrating with you?", "Diwali", "Sankranti", "Our anniversary", "New Year"),
  q("What did I first call you in my phone?", "Your full name", "A nickname", "Something funny", "Just your first name"),
];
const DREAMS: LibItem[] = [
  q("Where do I see us living in ten years?", "Right here", "A bigger home", "Another city", "Near family"),
  q("Which trip is on my wish list for us?", "Kashmir", "Kerala backwaters", "Europe", "Southeast Asia"),
  q("What would I love us to do together this year?", "Travel more", "Get fit together", "Learn something new", "Save for something big"),
  q("My dream for our home?", "A garden", "A big kitchen", "A reading corner", "A room for guests"),
  q("What tradition would I like us to start?", "A yearly trip", "A monthly date", "Sunday family lunch", "Writing notes each anniversary"),
  q("What matters most to me in our future?", "Health", "Peace at home", "Family close by", "Adventures together"),
  q("What would I do if we won a big prize?", "Buy a home", "Travel the world", "Help family", "Save most of it"),
  q("How would I like us to retire?", "Hill cottage", "Near the grandchildren", "Travelling", "Busy with a small business"),
  q("Which new hobby would I try with you?", "Dancing", "Gardening", "Cooking classes", "Trekking"),
  q("What's my big dream just for me?", "Start something of my own", "Write or create something", "Travel somewhere far", "Learn a new skill"),
  q("What would I like us to give back to?", "Education", "Animals", "Elders", "Our temple or community"),
  q("Which festival would I love to celebrate somewhere new?", "Diwali in Varanasi", "New Year by the sea", "Holi in Mathura", "Onam in Kerala"),
  q("What do I want our family to be known for?", "Warmth", "Fun", "Helping others", "Great food"),
  q("Which do I want more of in our life?", "Calm", "Adventure", "Laughter", "Time together"),
  q("What should we promise each other this year?", "More date nights", "Less phone time", "One new trip", "Say thanks every day"),
];

TOPICS.push(
  { id: "know-me", title: "How well do you know me", emoji: "💭", items: KNOW_ME, couple: true },
  { id: "love-languages", title: "Love languages", emoji: "💌", items: LOVE_LANG, couple: true },
  { id: "our-story", title: "Our story", emoji: "📖", items: OUR_STORY, couple: true },
  { id: "dreams", title: "Dreams & future", emoji: "🌅", items: DREAMS, couple: true },
  { id: "couples", title: "Couple this or that", emoji: "💛", items: COUPLE.filter((x) => x.kind === "pick").map((x) => q(x.text, ...(x.options ?? []).slice(0, 4))), couple: true },
);
