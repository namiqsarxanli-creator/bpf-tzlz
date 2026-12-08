// The live quiz: scoring, the host's state machine, one answer per question, time limits,
// the leaderboard, and FACEMARK's question form.
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("@/lib/staff", async (orig) => ({ ...(await orig<typeof import("@/lib/staff")>()), requireStaff: async () => ({ id: "x", login: "t", name: "T", role: "organiser" }) }));

import { getDb } from "@/db";
import { quizGames, quizQuestions, users, type User } from "@/db/schema";
import { requestOtp, verifyOtp } from "@/lib/auth";
import {
  advanceGame,
  answerQuestion,
  currentGame,
  joinGame,
  myQuizState,
  openGame,
  publicState,
  quizPoints,
  standings,
} from "@/lib/quiz";

async function person(email: string, name: string): Promise<User> {
  const r = await requestOtp(email);
  if (!r.ok) throw new Error();
  const v = await verifyOtp(email, r.code);
  if (!v.ok) throw new Error();
  const db = await getDb();
  const [u] = await db.update(users).set({ fullName: name, company: "Co", role: "retail", profileComplete: true }).where(eq(users.id, v.userId)).returning();
  return u;
}

const T = (az: string) => ({ az, en: "", ru: "" });

beforeAll(async () => {
  await getDb();
});

describe("quiz scoring", () => {
  it("1000 at once, 500 at the last second, 0 when wrong", () => {
    expect(quizPoints(true, 0, 20)).toBe(1000);
    expect(quizPoints(true, 10_000, 20)).toBe(750);
    expect(quizPoints(true, 20_000, 20)).toBe(500);
    expect(quizPoints(true, 25_000, 20)).toBe(500);
    expect(quizPoints(false, 0, 20)).toBe(0);
  });
});

describe("FACEMARK's question form", () => {
  it("an empty middle choice is dropped and the right answer still points at the right text; at most 10", async () => {
    const { saveQuizQuestionAction } = await import("@/app/facemark/quiz/actions");
    const fd = new FormData();
    fd.set("textAz", "Paytaxt?");
    fd.set("seconds", "20");
    fd.set("position", "1");
    fd.set("opt0Az", "Gəncə");
    fd.set("opt1Az", "");
    fd.set("opt2Az", "Bakı");
    fd.set("opt2En", "Baku");
    fd.set("correct", "2");
    expect(await saveQuizQuestionAction(undefined, fd)).toMatchObject({ ok: expect.any(String) });
    const db = await getDb();
    const [q] = await db.select().from(quizQuestions).where(eq(quizQuestions.position, 1));
    expect(q.options.map((o) => o.az)).toEqual(["Gəncə", "Bakı"]);
    expect(q.correct).toBe(1);
    expect(q.options[1].en).toBe("Baku");

    const bad = new FormData();
    bad.set("textAz", "X?");
    bad.set("opt0Az", "a");
    bad.set("opt1Az", "b");
    bad.set("correct", "3");
    expect(await saveQuizQuestionAction(undefined, bad)).toMatchObject({ error: expect.any(String) });

    for (let i = 2; i <= 10; i++) {
      const f = new FormData();
      f.set("textAz", `Sual ${i}`);
      f.set("position", String(i));
      f.set("opt0Az", "Bəli");
      f.set("opt1Az", "Xeyr");
      f.set("correct", "0");
      f.set("seconds", "10");
      expect(await saveQuizQuestionAction(undefined, f)).toMatchObject({ ok: expect.any(String) });
    }
    const eleventh = new FormData();
    eleventh.set("textAz", "11?");
    eleventh.set("opt0Az", "a");
    eleventh.set("opt1Az", "b");
    eleventh.set("correct", "0");
    expect(await saveQuizQuestionAction(undefined, eleventh)).toMatchObject({ error: expect.stringContaining("10") });
  });
});

describe("a game", () => {
  it("lobby -> questions -> reveal -> finished, with one answer each and a fair leaderboard", async () => {
    const [fast, slow, wrong, idle] = await Promise.all([
      person("fast@quiz.az", "Fast"),
      person("slow@quiz.az", "Slow"),
      person("wrong@quiz.az", "Wrong"),
      person("idle@quiz.az", "Idle"),
    ]);
    expect(await openGame()).toEqual({ ok: true });
    const g0 = (await currentGame())!;
    expect(g0.status).toBe("lobby");
    expect(g0.questions).toHaveLength(10);
    for (const u of [fast, slow, wrong, idle]) await joinGame(g0.id, u.id);
    await joinGame(g0.id, fast.id); // joining twice is fine

    // answering in the lobby is refused
    expect(await answerQuestion(fast.id, g0.id, 0, 1)).toEqual({ error: "closed" });

    // the host's "next" twice from the same screen moves only once
    expect(await advanceGame(g0.id, { status: "lobby", index: -1 }, "next")).toBe(true);
    expect(await advanceGame(g0.id, { status: "lobby", index: -1 }, "next")).toBe(false);

    let pub = await publicState();
    expect(pub.status).toBe("question");
    expect(pub.correct).toBeNull(); // not before the reveal
    expect(pub.counts).toBeNull();
    expect(pub.players).toBe(4);

    const db = await getDb();
    // make "slow" answer later: move the start back 10 s for its answer only
    expect(await answerQuestion(fast.id, g0.id, 0, 1)).toEqual({ ok: true });
    expect(await answerQuestion(fast.id, g0.id, 0, 0)).toEqual({ error: "already" }); // a second tap changes nothing
    expect(await answerQuestion(wrong.id, g0.id, 0, 0)).toEqual({ ok: true });
    expect(await answerQuestion(wrong.id, g0.id, 0, 1)).toEqual({ error: "already" }); // cannot switch to the right one
    await db.update(quizGames).set({ questionStartedAt: new Date(Date.now() - 10_000) }).where(eq(quizGames.id, g0.id));
    expect(await answerQuestion(slow.id, g0.id, 0, 1)).toEqual({ ok: true });
    expect(await answerQuestion(idle.id, g0.id, 0, 9)).toEqual({ error: "bad" });

    pub = await publicState();
    expect(pub.answered).toBe(3);

    // "next" during a question is refused: the answer must be shown first
    expect(await advanceGame(g0.id, { status: "question", index: 0 }, "next")).toBe(false);
    expect(await advanceGame(g0.id, { status: "question", index: 0 }, "reveal")).toBe(true);
    pub = await publicState();
    expect(pub.status).toBe("reveal");
    expect(pub.correct).toBe(1);
    expect(pub.counts).toEqual([1, 2]);
    expect(await answerQuestion(idle.id, g0.id, 0, 1)).toEqual({ error: "closed" });

    const board = await standings({ id: g0.id, status: "reveal", questionIndex: 0 });
    expect(board.map((s) => s.name)).toEqual(["Fast", "Slow", "Idle", "Wrong"]); // equal scores: by name
    expect(board[0].score).toBeGreaterThan(board[1].score);
    expect(board[0].score).toBeGreaterThan(900);
    expect(board[1].score).toBeLessThan(800);

    const meWrong = await myQuizState(wrong.id);
    expect(meWrong).toMatchObject({ joined: true, choice: 0, points: 0, score: 0, players: 4 });
    const meFast = await myQuizState(fast.id);
    expect(meFast.rank).toBe(1);

    // the time runs out by itself on question 2
    expect(await advanceGame(g0.id, { status: "reveal", index: 0 }, "next")).toBe(true);
    await db.update(quizGames).set({ questionStartedAt: new Date(Date.now() - 60_000) }).where(eq(quizGames.id, g0.id));
    expect(await answerQuestion(fast.id, g0.id, 1, 0)).toEqual({ error: "closed" });
    pub = await publicState();
    expect(pub.status).toBe("reveal");
    expect(pub.index).toBe(1);

    // to the end
    let g = (await currentGame())!;
    while (g.status !== "finished") {
      const to = g.status === "question" ? "reveal" : "next";
      expect(await advanceGame(g.id, { status: g.status, index: g.questionIndex }, to)).toBe(true);
      g = (await currentGame())!;
    }
    expect(g.questionIndex).toBe(9);
    const final = await myQuizState(fast.id);
    expect(final.top[0]).toMatchObject({ name: "Fast" });
    expect(await advanceGame(g.id, { status: "finished", index: 9 }, "next")).toBe(false);
  });

  it("questions edited during a game do not change it", async () => {
    await openGame();
    const g = (await currentGame())!;
    const db = await getDb();
    await db.update(quizQuestions).set({ text: T("Dəyişdi") }).where(eq(quizQuestions.position, 1));
    expect((await currentGame())!.questions[0].text.az).toBe("Paytaxt?");
    expect(g.id).toBe((await currentGame())!.id);
  });
});
