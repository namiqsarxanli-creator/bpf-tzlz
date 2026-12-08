import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import {
  quizAnswers,
  quizGames,
  quizPlayers,
  quizQuestions,
  users,
  type QuizGame,
  type QuizQuestion,
  type QuizSnapshot,
  type QuizStatus,
  type QuizText,
} from "@/db/schema";
import type { Locale } from "@/lib/locale";

/** "10 suallıq": FACEMARK writes at most this many; a game plays them in order. */
export const QUIZ_MAX = 10;
export const QUIZ_SECONDS = [10, 15, 20, 30] as const;
/** Answers that left the phone in the last second still count (network delay). */
const GRACE_MS = 1500;

export function quizText(t: QuizText, locale: Locale): string {
  return (locale === "az" ? t.az : t[locale]) || t.az;
}

/** Kahoot's rule: a correct answer earns 1000 at once, falling to 500 at the last second. */
export function quizPoints(correct: boolean, ms: number, seconds: number): number {
  if (!correct) return 0;
  const share = Math.min(1, Math.max(0, ms / (seconds * 1000)));
  return Math.round(1000 * (1 - share / 2));
}

// ---------- questions (FACEMARK's editor) ----------

export async function listQuizQuestions(): Promise<QuizQuestion[]> {
  const db = await getDb();
  return db.select().from(quizQuestions).orderBy(asc(quizQuestions.position), asc(quizQuestions.updatedAt));
}

export type QuestionInput = { text: QuizText; options: QuizText[]; correct: number; seconds: number; position: number };

/** Returns an error in Azerbaijani (the panel's language), or null when the question is usable. */
export function questionProblem(q: QuestionInput): string | null {
  if (!q.text.az) return "Sualın mətni (AZ) boş ola bilməz.";
  if (q.options.length < 2) return "Ən azı 2 cavab variantı yazın (AZ).";
  if (q.options.length > 4) return "Ən çoxu 4 cavab variantı ola bilər.";
  if (q.options.some((o) => !o.az)) return "Hər cavab variantının AZ mətni olmalıdır.";
  if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= q.options.length) return "Düzgün cavabı seçin.";
  if (!(QUIZ_SECONDS as readonly number[]).includes(q.seconds)) return "Vaxt 10, 15, 20 və ya 30 saniyə ola bilər.";
  return null;
}

// ---------- the game ----------

/** The newest game (the one on the big screen), or null before the first one. */
export async function currentGame(): Promise<QuizGame | null> {
  const db = await getDb();
  const [g] = await db.select().from(quizGames).orderBy(desc(quizGames.createdAt)).limit(1);
  return g ?? null;
}

export function deadline(g: Pick<QuizGame, "questionStartedAt" | "questionIndex" | "questions">): number | null {
  const q = g.questions[g.questionIndex];
  if (!q || !g.questionStartedAt) return null;
  return g.questionStartedAt.getTime() + q.seconds * 1000;
}

/** A new game in the lobby, with the questions as they are now. */
export async function openGame(): Promise<{ error: string } | { ok: true }> {
  const questions = (await listQuizQuestions()).slice(0, QUIZ_MAX);
  if (questions.length === 0) return { error: "Əvvəlcə ən azı bir sual yazın." };
  const bad = questions.findIndex((q) => questionProblem({ ...q, position: q.position }));
  if (bad >= 0) return { error: `${bad + 1}-ci sualda problem var: ${questionProblem(questions[bad])}` };
  const snapshot: QuizSnapshot[] = questions.map((q) => ({ id: q.id, text: q.text, options: q.options, correct: q.correct, seconds: q.seconds }));
  const db = await getDb();
  await db.insert(quizGames).values({ questions: snapshot });
  return { ok: true };
}

/**
 * The host's buttons. Each one only moves the game on from the state the host saw
 * (gameId + index + status), so a double click or two open panels cannot skip a question.
 */
export async function advanceGame(
  gameId: string,
  from: { status: QuizStatus; index: number },
  to: "next" | "reveal" | "finish",
): Promise<boolean> {
  const db = await getDb();
  const [g] = await db.select().from(quizGames).where(eq(quizGames.id, gameId));
  if (!g || g.status !== from.status || g.questionIndex !== from.index || g.status === "finished") return false;
  const same = and(eq(quizGames.id, gameId), eq(quizGames.status, from.status), eq(quizGames.questionIndex, from.index));
  const now = new Date();
  let set: Partial<QuizGame>;
  if (to === "reveal") {
    if (g.status !== "question") return false;
    set = { status: "reveal", updatedAt: now };
  } else if (to === "finish") {
    set = { status: "finished", updatedAt: now };
  } else {
    // next: from the lobby to question 1, or from an answer to the next question
    if (g.status === "question") return false; // show the answer first
    const next = g.questionIndex + 1;
    set = next >= g.questions.length ? { status: "finished", updatedAt: now } : { status: "question", questionIndex: next, questionStartedAt: now, updatedAt: now };
  }
  const done = await db.update(quizGames).set(set).where(same).returning({ id: quizGames.id });
  return done.length === 1;
}

/** When the time is up the answer shows by itself (the host does not have to click). */
export async function revealIfTimeUp(g: QuizGame): Promise<boolean> {
  const end = deadline(g);
  if (g.status !== "question" || end === null || Date.now() < end + GRACE_MS) return false;
  return advanceGame(g.id, { status: "question", index: g.questionIndex }, "reveal");
}

export async function joinGame(gameId: string, userId: string): Promise<void> {
  const db = await getDb();
  await db.insert(quizPlayers).values({ gameId, userId }).onConflictDoNothing();
}

export type AnswerResult = { ok: true } | { error: "closed" | "already" | "bad" };

export async function answerQuestion(userId: string, gameId: string, index: number, choice: number): Promise<AnswerResult> {
  const db = await getDb();
  const [g] = await db.select().from(quizGames).where(eq(quizGames.id, gameId));
  if (!g || g.status !== "question" || g.questionIndex !== index || !g.questionStartedAt) return { error: "closed" };
  const q = g.questions[index];
  if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return { error: "bad" };
  const ms = Date.now() - g.questionStartedAt.getTime();
  if (ms > q.seconds * 1000 + GRACE_MS) return { error: "closed" };
  const correct = choice === q.correct;
  await db.insert(quizPlayers).values({ gameId, userId }).onConflictDoNothing();
  const added = await db
    .insert(quizAnswers)
    .values({ gameId, questionIndex: index, userId, choice, correct, ms: Math.max(0, ms), points: quizPoints(correct, Math.max(0, ms), q.seconds) })
    .onConflictDoNothing()
    .returning({ c: quizAnswers.choice });
  return added.length ? { ok: true } : { error: "already" };
}

// ---------- what everyone sees ----------

/** The public state the big screen and the phones follow (no names, no correct answer until it is shown). */
export type QuizPublic = {
  gameId: string | null;
  status: QuizStatus | "none";
  index: number;
  total: number;
  question: { text: QuizText; options: QuizText[]; seconds: number; startedAt: number } | null;
  /** Shown once the answer is revealed. */
  correct: number | null;
  /** How many picked each option, once revealed. */
  counts: number[] | null;
  answered: number;
  players: number;
};

export async function publicState(): Promise<QuizPublic> {
  let g = await currentGame();
  if (g && (await revealIfTimeUp(g))) g = await currentGame();
  if (!g) return { gameId: null, status: "none", index: -1, total: 0, question: null, correct: null, counts: null, answered: 0, players: 0 };
  const db = await getDb();
  const q = g.questions[g.questionIndex];
  const [{ players }] = await db.select({ players: sql<number>`count(*)::int` }).from(quizPlayers).where(eq(quizPlayers.gameId, g.id));
  let answered = 0;
  let counts: number[] | null = null;
  if (q) {
    const rows = await db
      .select({ choice: quizAnswers.choice, n: sql<number>`count(*)::int` })
      .from(quizAnswers)
      .where(and(eq(quizAnswers.gameId, g.id), eq(quizAnswers.questionIndex, g.questionIndex)))
      .groupBy(quizAnswers.choice);
    answered = rows.reduce((a, r) => a + r.n, 0);
    if (g.status !== "question") {
      counts = q.options.map((_, i) => rows.find((r) => r.choice === i)?.n ?? 0);
    }
  }
  const showQuestion = q && g.status !== "lobby";
  return {
    gameId: g.id,
    status: g.status,
    index: g.questionIndex,
    total: g.questions.length,
    question: showQuestion ? { text: q.text, options: q.options, seconds: q.seconds, startedAt: g.questionStartedAt?.getTime() ?? 0 } : null,
    correct: showQuestion && g.status !== "question" ? q.correct : null,
    counts,
    answered,
    players,
  };
}

export type Standing = { userId: string; name: string; company: string; score: number; correct: number; rank: number };

/** Everyone who joined, best first: points, then the faster total time on correct answers. */
async function computeStandings(gameId: string): Promise<Standing[]> {
  const db = await getDb();
  const rows = await db
    .select({
      userId: quizPlayers.userId,
      name: users.fullName,
      company: users.company,
      score: sql<number>`coalesce(sum(${quizAnswers.points}), 0)::int`,
      correct: sql<number>`count(*) filter (where ${quizAnswers.correct})::int`,
      time: sql<number>`coalesce(sum(${quizAnswers.ms}) filter (where ${quizAnswers.correct}), 0)::int`,
    })
    .from(quizPlayers)
    .innerJoin(users, eq(users.id, quizPlayers.userId))
    .leftJoin(quizAnswers, and(eq(quizAnswers.gameId, quizPlayers.gameId), eq(quizAnswers.userId, quizPlayers.userId)))
    .where(eq(quizPlayers.gameId, gameId))
    .groupBy(quizPlayers.userId, users.fullName, users.company)
    .orderBy(sql`4 desc`, sql`6 asc`, asc(users.fullName));
  return rows.map((r, i) => ({ userId: r.userId, name: r.name, company: r.company, score: r.score, correct: r.correct, rank: i + 1 }));
}

// After each answer is shown, hundreds of phones ask for their place at once: one query per
// game state per app process, shared for a few seconds.
const cache = new Map<string, { at: number; value: Promise<Standing[]> }>();
export function standings(g: Pick<QuizGame, "id" | "status" | "questionIndex">): Promise<Standing[]> {
  const key = `${g.id}:${g.status}:${g.questionIndex}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 3000) return hit.value;
  const value = computeStandings(g.id);
  cache.set(key, { at: Date.now(), value });
  value.catch(() => cache.delete(key));
  for (const [k, v] of cache) if (Date.now() - v.at > 60_000) cache.delete(k);
  return value;
}

/** One player's view: their answer to the open question, their last result, score and place. */
export type QuizMe = {
  gameId: string | null;
  joined: boolean;
  /** The answer given to the current question, if any. */
  choice: number | null;
  /** Points from the current question (shown after the reveal). */
  points: number | null;
  score: number;
  rank: number | null;
  players: number;
  top: { name: string; company: string; score: number }[];
};

export async function myQuizState(userId: string): Promise<QuizMe> {
  const g = await currentGame();
  if (!g) return { gameId: null, joined: false, choice: null, points: null, score: 0, rank: null, players: 0, top: [] };
  const db = await getDb();
  const [[joined], [answer]] = await Promise.all([
    db.select({ u: quizPlayers.userId }).from(quizPlayers).where(and(eq(quizPlayers.gameId, g.id), eq(quizPlayers.userId, userId))),
    db
      .select({ choice: quizAnswers.choice, points: quizAnswers.points })
      .from(quizAnswers)
      .where(and(eq(quizAnswers.gameId, g.id), eq(quizAnswers.questionIndex, g.questionIndex), eq(quizAnswers.userId, userId))),
  ]);
  const shown = g.status === "reveal" || g.status === "finished";
  const list = shown ? await standings(g) : [];
  const mine = list.find((s) => s.userId === userId);
  return {
    gameId: g.id,
    joined: !!joined,
    choice: answer?.choice ?? null,
    points: shown ? (answer?.points ?? 0) : null,
    score: mine?.score ?? 0,
    rank: mine?.rank ?? null,
    players: list.length,
    top: g.status === "finished" ? list.slice(0, 3).map((s) => ({ name: s.name, company: s.company, score: s.score })) : [],
  };
}

/** Names that joined the lobby (newest first), for the big screen. */
export async function lobbyNames(gameId: string, limit = 40): Promise<string[]> {
  const db = await getDb();
  const rows = await db
    .select({ name: users.fullName })
    .from(quizPlayers)
    .innerJoin(users, eq(users.id, quizPlayers.userId))
    .where(eq(quizPlayers.gameId, gameId))
    .orderBy(desc(quizPlayers.joinedAt))
    .limit(limit);
  return rows.map((r) => r.name);
}
