import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    /** scrypt hash; null until the person sets a password after their first OTP sign-in. */
    passwordHash: text("password_hash"),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    fullName: text("full_name").notNull().default(""),
    company: text("company").notNull().default(""),
    position: text("position").notNull().default(""),
    phone: text("phone").notNull().default(""),
    linkedin: text("linkedin").notNull().default(""),
    bio: text("bio").notNull().default(""),
    /** One of ROLES in lib/taxonomy.ts; "" until the profile is filled in. */
    role: text("role").notNull().default(""),
    seeking: text("seeking").array().notNull().default(sql`'{}'::text[]`),
    offering: text("offering").array().notNull().default(sql`'{}'::text[]`),
    interests: text("interests").array().notNull().default(sql`'{}'::text[]`),
    /** Shown in networking suggestions and search. */
    discoverable: boolean("discoverable").notNull().default(true),
    profileComplete: boolean("profile_complete").notNull().default(false),
    /** Opaque token in the personal QR code. */
    cardToken: text("card_token").notNull(),
    locale: text("locale").notNull().default("az"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("users_email_uq").on(t.email),
    uniqueIndex("users_card_token_uq").on(t.cardToken),
  ],
);

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("otp_email_created_idx").on(t.email, t.createdAt)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Set for a short while after an e-mail code sign-in: until then the password may be (re)set without the old one. */
    reauthUntil: timestamp("reauth_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sessions_token_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)],
);

/** title is Azerbaijani; titleEn is shown in English (and Russian) when filled. */
export type Speaker = { name: string; title: string; titleEn?: string; role?: "moderator" | "speaker" };

export const programItems = pgTable("program_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** session = a panel people can add to their programme; other = registration, breaks, show. */
  kind: text("kind").notNull().default("session"),
  code: text("code").notNull().default(""),
  title: text("title").notNull(),
  titleEn: text("title_en").notNull().default(""),
  titleRu: text("title_ru").notNull().default(""),
  description: text("description").notNull().default(""),
  descriptionEn: text("description_en").notNull().default(""),
  descriptionRu: text("description_ru").notNull().default(""),
  /** "auditorium" | "b3b4" | "" */
  hall: text("hall").notNull().default(""),
  /** "HH:MM", event day only (8 Dec 2026, Asia/Baku). */
  startsAt: text("starts_at").notNull(),
  endsAt: text("ends_at").notNull(),
  speakers: jsonb("speakers").$type<Speaker[]>().notNull().default([]),
  qmeterUrl: text("qmeter_url").notNull().default(""),
  published: boolean("published").notNull().default(true),
  /** Set by "Sil" in the panel: hidden everywhere, attendees' picks kept, can be restored. */
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agendaItems = pgTable(
  "agenda_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    programItemId: uuid("program_item_id")
      .notNull()
      .references(() => programItems.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.programItemId] })],
);

export const MEETING_STATUSES = ["pending", "accepted", "declined", "cancelled"] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export const meetingRequests = pgTable(
  "meeting_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fromUserId: uuid("from_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toUserId: uuid("to_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    message: text("message").notNull().default(""),
    status: text("status").$type<MeetingStatus>().notNull().default("pending"),
    /** "request" = sent from the app; "qr" = met in person and scanned the card. */
    via: text("via").notNull().default("request"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (t) => [
    // One open-or-accepted link per pair, whichever direction it was sent in.
    uniqueIndex("meeting_pair_live_uq")
      .on(sql`least(${t.fromUserId}, ${t.toUserId})`, sql`greatest(${t.fromUserId}, ${t.toUserId})`)
      .where(sql`${t.status} in ('pending', 'accepted')`),
    index("meeting_to_idx").on(t.toUserId, t.status),
    index("meeting_from_idx").on(t.fromUserId, t.status),
  ],
);

export const blocks = pgTable(
  "blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] })],
);

/** Raw bytes (sponsor logos are small and kept in the database: no file storage to back up separately). */
const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => Buffer.from(v),
});

/** Sponsors and partners, edited by FACEMARK in /facemark/sponsors. */
export const sponsors = pgTable(
  "sponsors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Group heading as FACEMARK names it: "Baş sponsor", "Rəsmi tərəfdaş", "Media tərəfdaşı"... */
    category: text("category").notNull().default(""),
    categoryEn: text("category_en").notNull().default(""),
    categoryRu: text("category_ru").notNull().default(""),
    description: text("description").notNull().default(""),
    descriptionEn: text("description_en").notNull().default(""),
    descriptionRu: text("description_ru").notNull().default(""),
    website: text("website").notNull().default(""),
    /** PNG, JPEG or WebP (never SVG), at most 1 MB. */
    logo: bytea("logo"),
    logoType: text("logo_type").notNull().default(""),
    /** Bumped on every new logo, so browsers fetch the new one. */
    logoVersion: integer("logo_version").notNull().default(0),
    /** Lower first; groups appear in the order of their first sponsor. */
    sortOrder: integer("sort_order").notNull().default(100),
    published: boolean("published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sponsors_order_idx").on(t.sortOrder)],
);

/** Suggestions and complaints from attendees, read by FACEMARK in /facemark/feedback. */
export const feedback = pgTable(
  "feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The sender's id, for rate limits. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    /** false = sent anonymously: FACEMARK does not see who wrote it. */
    showName: boolean("show_name").notNull().default(true),
    kind: text("kind").notNull().$type<"suggestion" | "complaint">(),
    message: text("message").notNull(),
    status: text("status").notNull().default("new").$type<"new" | "read">(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("feedback_created_idx").on(t.createdAt), index("feedback_user_idx").on(t.userId, t.createdAt)],
);

/**
 * FACEMARK's own accounts for the organiser panel (/facemark), separate from attendees:
 * a username and a password set by AIWorks, no e-mail code, no attendee profile.
 */
export const staffAccounts = pgTable(
  "staff_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** What they type to sign in (lower case). Need not be an e-mail address. */
    login: text("login").notNull(),
    name: text("name").notNull().default(""),
    role: text("role").notNull().default("organiser").$type<"organiser" | "admin">(),
    passwordHash: text("password_hash").notNull(),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("staff_login_uq").on(t.login)],
);

export const staffSessions = pgTable(
  "staff_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull(),
    staffId: uuid("staff_id")
      .notNull()
      .references(() => staffAccounts.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("staff_sessions_token_uq").on(t.tokenHash), index("staff_sessions_staff_idx").on(t.staffId)],
);

// ---------- live quiz (Kahoot-style), run by FACEMARK from /facemark/quiz ----------

/** One answer choice; en/ru fall back to az when empty. */
export type QuizText = { az: string; en: string; ru: string };

/** A question as FACEMARK writes it (at most QUIZ_MAX of them, by position). */
export const quizQuestions = pgTable("quiz_questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  position: integer("position").notNull().default(1),
  text: jsonb("text").$type<QuizText>().notNull(),
  /** 2 to 4 choices. */
  options: jsonb("options").$type<QuizText[]>().notNull(),
  correct: integer("correct").notNull().default(0),
  seconds: integer("seconds").notNull().default(20),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** The questions as they were when the game started: edits during a game do not change it. */
export type QuizSnapshot = { id: string; text: QuizText; options: QuizText[]; correct: number; seconds: number };
export const QUIZ_STATUSES = ["lobby", "question", "reveal", "finished"] as const;
export type QuizStatus = (typeof QUIZ_STATUSES)[number];

/** One play-through. The newest row is the current game. */
export const quizGames = pgTable(
  "quiz_games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    status: text("status").$type<QuizStatus>().notNull().default("lobby"),
    /** -1 in the lobby, then 0.. */
    questionIndex: integer("question_index").notNull().default(-1),
    questions: jsonb("questions").$type<QuizSnapshot[]>().notNull(),
    questionStartedAt: timestamp("question_started_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("quiz_games_created_idx").on(t.createdAt)],
);

export const quizPlayers = pgTable(
  "quiz_players",
  {
    gameId: uuid("game_id")
      .notNull()
      .references(() => quizGames.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.userId] })],
);

/** One answer per player per question (the primary key makes a second tap a no-op). */
export const quizAnswers = pgTable(
  "quiz_answers",
  {
    gameId: uuid("game_id")
      .notNull()
      .references(() => quizGames.id, { onDelete: "cascade" }),
    questionIndex: integer("question_index").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    choice: integer("choice").notNull(),
    correct: boolean("correct").notNull(),
    points: integer("points").notNull(),
    /** Time from the question opening to the answer, measured on the server. */
    ms: integer("ms").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.questionIndex, t.userId] }), index("quiz_answers_user_idx").on(t.gameId, t.userId)],
);

export type User = typeof users.$inferSelect;
export type StaffAccount = typeof staffAccounts.$inferSelect;
export type Sponsor = typeof sponsors.$inferSelect;
export type Feedback = typeof feedback.$inferSelect;
export type ProgramItem = typeof programItems.$inferSelect;
export type QuizQuestion = typeof quizQuestions.$inferSelect;
export type QuizGame = typeof quizGames.$inferSelect;
export type MeetingRequest = typeof meetingRequests.$inferSelect;
