import { sql } from "drizzle-orm";
import { boolean, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/** One person, known by their phone number. */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  phone: text("phone").notNull().unique(),
  name: text("name"),
  photoUrl: text("photo_url"),
  /** Hue for the ring around their face, so a family on a map reads at a glance. */
  hue: integer("hue").notNull().default(160),
  /** Location sharing paused everywhere until this moment. */
  pausedUntil: timestamp("paused_until", { withTimezone: true }),
  /** Whether their circles can see their screen time. Off until they turn it on. */
  screenShare: boolean("screen_share").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    phone: text("phone").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("otp_phone_idx").on(t.phone, t.createdAt)]
);

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A family, or any small group that looks after each other. */
export const circles = pgTable("circles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull().default("🏡"),
  /** Tell the circle when someone sharing drives goes faster than this (km/h). Null: off. */
  speedAlert: integer("speed_alert"),
  /** Today's Game: "family" questions, or "couple" ones (used only while the circle is exactly two). */
  gameType: text("game_type").notNull().default("family"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const memberships = pgTable(
  "memberships",
  {
    circleId: uuid("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["admin", "member"] }).notNull().default("member"),
    /** Whether this circle can see where you are. */
    sharing: boolean("sharing").notNull().default(true),
    /** Whether this circle can see your screen time. Off until you turn it on, circle by circle. */
    screenShare: boolean("screen_share").notNull().default(false),
    /** Whether this circle can see your drives. Off until you turn it on. */
    driveShare: boolean("drive_share").notNull().default(false),
    /** What they call you here: "Amma", "Dad". Optional. */
    nickname: text("nickname"),
    lastSeenSpaceAt: timestamp("last_seen_space_at", { withTimezone: true }).notNull().defaultNow(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.circleId, t.userId] }), index("membership_user_idx").on(t.userId)]
);

export const invites = pgTable("invites", {
  code: text("code").primaryKey(),
  circleId: uuid("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Where each person last was. Only the latest point is kept: no history, by design. */
export const locations = pgTable("locations", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  accuracy: doublePrecision("accuracy"),
  speed: doublePrecision("speed"),
  battery: integer("battery"),
  charging: boolean("charging"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const places = pgTable(
  "places",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    circleId: uuid("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["home", "school", "work", "gym", "other"] }).notNull().default("other"),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    radius: integer("radius").notNull().default(150),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("places_circle_idx").on(t.circleId)]
);

/** Who is inside which place right now, so arriving and leaving can be noticed once. */
export const presence = pgTable(
  "presence",
  {
    placeId: uuid("place_id").notNull().references(() => places.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    since: timestamp("since", { withTimezone: true }).notNull().defaultNow(),
    /** First fix seen outside the place; "left" is announced only if they're still outside a few minutes later. */
    outsideSince: timestamp("outside_since", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.placeId, t.userId] })]
);

/**
 * Everything in a circle's Space. Moments people share, and the quiet things
 * that happen on their own: arrivals, check-ins, an SOS.
 */
export const posts = pgTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    circleId: uuid("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["moment", "answer", "checkin", "arrived", "left", "sos", "joined", "screen"] }).notNull(),
    text: text("text"),
    photoUrl: text("photo_url"),
    /** A voice note: the file, its length, and a small waveform to draw. */
    audioUrl: text("audio_url"),
    audioSeconds: integer("audio_seconds"),
    audioPeaks: text("audio_peaks"),
    /** A shared link, with the preview fetched when it was posted. */
    linkUrl: text("link_url"),
    linkTitle: text("link_title"),
    linkImage: text("link_image"),
    linkSite: text("link_site"),
    /** A surprise drop: sealed until this moment for everyone but the writer. */
    unlockAt: timestamp("unlock_at", { withTimezone: true }),
    /** Whether "it just opened" has gone out. */
    openedNotified: boolean("opened_notified").notNull().default(false),
    /** Who can see it. Null means the whole circle; the writer always can. */
    audience: uuid("audience").array(),
    /** For an answer: the day's question it answers. */
    prompt: text("prompt"),
    placeId: uuid("place_id").references(() => places.id, { onDelete: "set null" }),
    placeName: text("place_name"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    /** Structured content for special posts, e.g. a screen-time snapshot. */
    data: jsonb("data"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("posts_circle_idx").on(t.circleId, t.createdAt)]
);

export const reactions = pgTable(
  "reactions",
  {
    postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })]
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("comments_post_idx").on(t.postId, t.createdAt)]
);

export const pushSubs = pgTable(
  "push_subs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("push_endpoint_idx").on(t.endpoint)]
);

/** Phones running the FamCircle app: an Expo push token each. */
export const appDevices = pgTable(
  "app_devices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    platform: text("platform").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("app_devices_token_idx").on(t.token), index("app_devices_user_idx").on(t.userId)]
);

/** Uploaded photos when no blob store is configured (local development). */
export const files = pgTable("files", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: text("type").notNull(),
  data: text("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().default(sql`now()`),
});

/** The in-app inbox: one row per person per thing worth telling them. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    circleId: uuid("circle_id").references(() => circles.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    postId: uuid("post_id").references(() => posts.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    url: text("url"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)]
);

/** The family calendar: one row per plan; repeats are expanded when read. */
export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    circleId: uuid("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    emoji: text("emoji").notNull().default("📅"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    allDay: boolean("all_day").notNull().default(false),
    repeat: text("repeat", { enum: ["none", "daily", "weekly", "monthly", "yearly"] }).notNull().default("none"),
    placeName: text("place_name"),
    notes: text("notes"),
    /** Who it's for. Null means the whole circle; the creator always sees it. */
    audience: uuid("audience").array(),
    remindMinutes: integer("remind_minutes"),
    nextRemindAt: timestamp("next_remind_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("events_circle_idx").on(t.circleId, t.startsAt)]
);

export const eventRsvps = pgTable(
  "event_rsvps",
  {
    eventId: uuid("event_id").notNull().references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["going", "no"] }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.userId] })]
);

/** "Report post": the reporter stops seeing it, the circle's admins are told, and we review it. */
export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    reporterId: uuid("reporter_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("reports_post_reporter_idx").on(t.postId, t.reporterId)]
);

/**
 * Screen time: one row per person per day (the phone's own calendar day).
 * Android sends exact minutes with an app breakdown; iPhone sends an
 * approximate total, because Apple keeps app details on the phone.
 */
export const screenTime = pgTable(
  "screen_time",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    day: text("day").notNull(),
    /** Minutes. */
    total: integer("total").notNull(),
    cats: jsonb("cats").$type<{ k: string; m: number }[]>(),
    apps: jsonb("apps").$type<{ n: string; c: string; m: number; p?: string }[]>(),
    pickups: integer("pickups"),
    longest: integer("longest"),
    late: integer("late"),
    approx: boolean("approx").notNull().default(false),
    platform: text("platform").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })]
);

/**
 * App icons as phones show them (Android package name → small PNG, base64),
 * so the screen-time card shows each app's real icon. Shared by everyone:
 * an app's icon isn't personal.
 */
export const appIcons = pgTable("app_icons", {
  pkg: text("pkg").primaryKey(),
  png: text("png").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Drives: recorded by the phone when it goes faster than about 25 km/h, kept two
 * weeks, seen only by circles the driver shares drives with. `points` is the
 * simplified route: [lat, lng, km/h, seconds from start].
 */
export const trips = pgTable(
  "trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }).notNull(),
    startLat: doublePrecision("start_lat").notNull(),
    startLng: doublePrecision("start_lng").notNull(),
    endLat: doublePrecision("end_lat").notNull(),
    endLng: doublePrecision("end_lng").notNull(),
    startLabel: text("start_label"),
    endLabel: text("end_label"),
    endPlaceId: uuid("end_place_id").references(() => places.id, { onDelete: "set null" }),
    /** Metres. */
    distance: integer("distance").notNull(),
    /** Seconds. */
    duration: integer("duration").notNull(),
    /** km/h. */
    topSpeed: integer("top_speed").notNull(),
    points: jsonb("points").$type<[number, number, number, number][]>().notNull(),
    passenger: boolean("passenger").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("trips_user_idx").on(t.userId, t.startedAt)]
);

/** Today's Game: three questions a circle gets each morning. */
export const gameDrops = pgTable(
  "game_drops",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    circleId: uuid("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    /** The game day (India time, starting 6 am), YYYY-MM-DD. */
    day: text("day").notNull(),
    questions: jsonb("questions").$type<string[]>().notNull(),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    revealedAt: timestamp("revealed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("game_drops_circle_day").on(t.circleId, t.day)]
);

/** One person's answers to a drop, in question order: an option number, a person's id, or their words. */
export const gameAnswers = pgTable(
  "game_answers",
  {
    dropId: uuid("drop_id").notNull().references(() => gameDrops.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    answers: jsonb("answers").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.dropId, t.userId] })]
);

/**
 * A game someone starts for chosen people in the circle: their own quiz, a
 * festival pack, or family trivia. Played in their own time, or live (the
 * host moves everyone through the questions together).
 */
export type GameQ = { text: string; kind: "pick" | "who" | "say"; options?: string[]; answer?: number };
export const games = pgTable(
  "games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    circleId: uuid("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    emoji: text("emoji").notNull().default("🎲"),
    questions: jsonb("questions").$type<GameQ[]>().notNull(),
    players: jsonb("players").$type<string[]>().notNull(),
    live: boolean("live").notNull().default(false),
    /** Live: "lobby", "question" (step = which), "done". In your own time: "open" or "done". */
    phase: text("phase").notNull().default("open"),
    step: integer("step").notNull().default(0),
    stepAt: timestamp("step_at", { withTimezone: true }),
    doneAt: timestamp("done_at", { withTimezone: true }),
    /** People who removed this finished game from their own list. */
    hiddenFor: jsonb("hidden_for").$type<string[]>().notNull().default([]),
    /** Secret100: optional bet/reward the loser owes the winner ("Ice cream"). */
    stake: text("stake"),
    /** Secret100 while waiting for numbers: the two players' ids, sorted. One waiting game per pair. */
    pairKey: text("pair_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("games_circle_idx").on(t.circleId, t.createdAt), uniqueIndex("games_waiting_pair_idx").on(t.circleId, t.pairKey).where(sql`pair_key is not null`)]
);

/** One player's answers to a game; each { v, ms } (ms: how fast, live only; at: server time a board-game move landed), null until answered. */
export const gamePlays = pgTable(
  "game_plays",
  {
    gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    answers: jsonb("answers").$type<({ v: string; ms?: number; at?: number } | null)[]>().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.userId] })]
);

/** Family facts for trivia: a question about the family, its answer, and a few wrong answers. */
export const triviaFacts = pgTable(
  "trivia_facts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    circleId: uuid("circle_id").notNull().references(() => circles.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    wrong: jsonb("wrong").$type<string[]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("trivia_facts_circle_idx").on(t.circleId)]
);
