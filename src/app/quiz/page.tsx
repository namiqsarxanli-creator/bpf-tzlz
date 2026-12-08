import { PageBanner } from "@/components/EventArt";
import { QuizPlayer } from "@/components/quiz/QuizPlayer";
import { requireProfile } from "@/lib/auth";
import { getDict } from "@/lib/i18n";

/** The live quiz on the attendee's phone (the big screen is in the FACEMARK panel). */
export default async function QuizPage() {
  await requireProfile("/quiz");
  const { t, locale } = await getDict();
  return (
    <div className="space-y-4">
      <PageBanner title={t.quiz.title} subtitle={t.quiz.lead} />
      <QuizPlayer t={t.quiz} locale={locale} />
    </div>
  );
}
