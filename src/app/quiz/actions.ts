"use server";

import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { answerQuestion, joinGame, myQuizState, type AnswerResult, type QuizMe } from "@/lib/quiz";

// Called from the quiz page's own code (not forms). Only signed-in attendees with a profile play.
async function player() {
  const user = await getCurrentUser();
  return user?.passwordHash && user.profileComplete ? user : null;
}

export async function joinQuizAction(gameId: string): Promise<QuizMe | null> {
  const user = await player();
  if (!user || !isUuid(gameId)) return null;
  await joinGame(gameId, user.id);
  return myQuizState(user.id);
}

export async function answerQuizAction(gameId: string, index: number, choice: number): Promise<AnswerResult> {
  const user = await player();
  if (!user || !isUuid(gameId) || !Number.isInteger(index) || !Number.isInteger(choice)) return { error: "bad" };
  return answerQuestion(user.id, gameId, index, choice);
}

export async function myQuizAction(): Promise<QuizMe | null> {
  const user = await player();
  return user ? myQuizState(user.id) : null;
}

