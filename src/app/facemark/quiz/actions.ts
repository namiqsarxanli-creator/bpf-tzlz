"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { FormState } from "@/app/actions";
import { getDb } from "@/db";
import { QUIZ_STATUSES, quizQuestions, type QuizStatus, type QuizText } from "@/db/schema";
import { isUuid } from "@/lib/ids";
import { advanceGame, currentGame, lobbyNames, openGame, QUIZ_MAX, questionProblem, standings, type QuestionInput } from "@/lib/quiz";
import { nudge } from "@/lib/quiz-live";
import { requireStaff } from "@/lib/staff";

function s(fd: FormData, k: string, max: number): string {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Reads the question form: AZ/EN/RU text, up to 4 choices (an empty AZ choice is left out). */
function readQuestionForm(fd: FormData): QuestionInput | { error: string } {
  const text: QuizText = { az: s(fd, "textAz", 300), en: s(fd, "textEn", 300), ru: s(fd, "textRu", 300) };
  const slot = Number(s(fd, "correct", 2));
  const options: QuizText[] = [];
  let correct = -1;
  for (let i = 0; i < 4; i++) {
    const o = { az: s(fd, `opt${i}Az`, 120), en: s(fd, `opt${i}En`, 120), ru: s(fd, `opt${i}Ru`, 120) };
    if (!o.az) {
      if (i === slot) return { error: "Düzgün kimi seçilən variantın AZ mətni boşdur." };
      continue;
    }
    if (i === slot) correct = options.length;
    options.push(o);
  }
  const position = Number(s(fd, "position", 3));
  return { text, options, correct, seconds: Number(s(fd, "seconds", 3)) || 20, position: Number.isInteger(position) ? Math.max(1, Math.min(99, position)) : 1 };
}

export async function saveQuizQuestionAction(_: FormState, fd: FormData): Promise<FormState> {
  await requireStaff("/facemark/quiz");
  const id = s(fd, "id", 40);
  if (id && !isUuid(id)) return { error: "Bu sual tapılmadı. Səhifəni yeniləyin." };
  const q = readQuestionForm(fd);
  if ("error" in q) return q;
  const problem = questionProblem(q);
  if (problem) return { error: problem };
  const db = await getDb();
  const values = { ...q, updatedAt: new Date() };
  if (id) {
    const done = await db.update(quizQuestions).set(values).where(eq(quizQuestions.id, id)).returning({ id: quizQuestions.id });
    if (!done.length) return { error: "Bu sual artıq silinib. Səhifəni yeniləyin." };
  } else {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(quizQuestions);
    if (n >= QUIZ_MAX) return { error: `Ən çoxu ${QUIZ_MAX} sual ola bilər.` };
    await db.insert(quizQuestions).values(values);
  }
  revalidatePath("/facemark/quiz");
  return { ok: id ? "Sual yadda saxlandı." : "Sual əlavə olundu." };
}

export async function deleteQuizQuestionAction(fd: FormData): Promise<void> {
  await requireStaff("/facemark/quiz");
  const id = s(fd, "id", 40);
  if (!isUuid(id) || fd.get("confirm") !== "on") return;
  const db = await getDb();
  await db.delete(quizQuestions).where(eq(quizQuestions.id, id));
  revalidatePath("/facemark/quiz");
}

// ---------- the host's buttons (called from the panel's and the big screen's own code) ----------

export async function openQuizGameAction(): Promise<{ error?: string }> {
  await requireStaff("/facemark/quiz");
  const r = await openGame();
  nudge();
  return "error" in r ? { error: r.error } : {};
}

export async function hostQuizAction(gameId: string, status: string, index: number, to: "next" | "reveal" | "finish"): Promise<boolean> {
  await requireStaff("/facemark/quiz");
  if (!isUuid(gameId) || !(QUIZ_STATUSES as readonly string[]).includes(status) || !Number.isInteger(index)) return false;
  if (!["next", "reveal", "finish"].includes(to)) return false;
  const ok = await advanceGame(gameId, { status: status as QuizStatus, index }, to);
  nudge();
  return ok;
}

/** What only the screen shows: names in the lobby, the leaderboard after an answer. */
export async function quizScreenAction(): Promise<{ names: string[]; top: { name: string; company: string; score: number; correct: number }[] }> {
  await requireStaff("/facemark/quiz");
  const g = await currentGame();
  if (!g) return { names: [], top: [] };
  if (g.status === "lobby") return { names: await lobbyNames(g.id), top: [] };
  if (g.status === "question") return { names: [], top: [] };
  const list = await standings(g);
  return { names: [], top: list.slice(0, 10).map(({ name, company, score, correct }) => ({ name, company, score, correct })) };
}
