import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { FEEDBACK_PAGE, feedbackCounts, listFeedback } from "@/lib/content";
import { markFeedbackAction } from "../actions";

const FMT = new Intl.DateTimeFormat("az-AZ", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baku" });

/** FACEMARK: attendees' suggestions and complaints, newest first. */
export default async function FeedbackInboxPage({ searchParams }: PageProps<"/facemark/feedback">) {
  await requireStaff("/facemark/feedback");
  const sp = await searchParams;
  const filter = sp.f === "suggestion" || sp.f === "complaint" || sp.f === "new" ? sp.f : "all";
  const shown = Math.min(5000, Math.max(FEEDBACK_PAGE, Number(typeof sp.n === "string" ? sp.n : 0) || FEEDBACK_PAGE));
  const after = typeof sp.after === "string" ? sp.after : undefined;
  const [{ items, hasMore, nextCursor }, counts] = await Promise.all([listFeedback(filter, shown, after), feedbackCounts()]);
  const tabs = [
    ["all", `Hamısı (${counts.total})`],
    ["new", `Oxunmamış (${counts.unread})`],
    ["suggestion", `Təklif (${counts.suggestion})`],
    ["complaint", `İrad (${counts.complaint})`],
  ] as const;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-navy">Təklif və iradlar</h1>
      <nav className="flex flex-wrap gap-2 text-sm">
        {tabs.map(([key, text]) => (
          <Link
            key={key}
            href={key === "all" ? "/facemark/feedback" : `/facemark/feedback?f=${key}`}
            className={`rounded-full px-3 py-1.5 font-medium ${filter === key ? "bg-navy text-white" : "border border-line bg-white text-navy"}`}
          >
            {text}
          </Link>
        ))}
      </nav>
      {items.length === 0 && <p className="card text-center text-sm text-muted">Hələ mesaj yoxdur.</p>}
      <ul className="space-y-3">
        {items.map((m) => (
          <li key={m.id} className={`card ${m.status === "new" ? "border-orange ring-1 ring-orange/30" : ""}`}>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`chip ${m.kind === "complaint" ? "bg-amber-50 text-amber-800" : "bg-sky-50 text-sky-800"}`}>
                {m.kind === "complaint" ? "İrad" : "Təklif"}
              </span>
              {m.status === "new" && <span className="chip bg-orange/10 text-orange-2">yeni</span>}
              <span className="ml-auto tabular-nums text-muted">{FMT.format(m.createdAt)}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">{m.message}</p>
            <div className="mt-3 flex items-end justify-between gap-3 text-xs">
              <p className="min-w-0 text-muted">
                {m.from ? (
                  <>
                    <span className="font-medium text-ink">{m.from.fullName || "Adsız"}</span>
                    {m.from.company && <> · {m.from.company}</>}
                    <br />
                    <a href={`mailto:${m.from.email}`} className="text-navy underline">
                      {m.from.email}
                    </a>
                  </>
                ) : (
                  "Anonim"
                )}
              </p>
              <form action={markFeedbackAction}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="status" value={m.status === "new" ? "read" : "new"} />
                <button className="whitespace-nowrap rounded-lg border border-line px-2.5 py-1.5 font-medium text-navy">
                  {m.status === "new" ? "Oxundu" : "Oxunmamış et"}
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
      {hasMore && (
        <Link
          href={`/facemark/feedback?${new URLSearchParams({ ...(filter === "all" ? {} : { f: filter }), after: nextCursor! })}`}
          className="btn-ghost w-full"
          scroll={false}
        >
          Növbəti mesajlar
        </Link>
      )}
      {after && (
        <Link href={filter === "all" ? "/facemark/feedback" : `/facemark/feedback?f=${filter}`} className="btn-ghost w-full">
          İlk səhifəyə qayıt
        </Link>
      )}
    </div>
  );
}
