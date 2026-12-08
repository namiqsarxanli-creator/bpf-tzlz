import { requireStaff } from "@/lib/staff";
import { listProgram, organiserStats } from "@/lib/data";
import { INTERESTS, label, ROLES } from "@/lib/taxonomy";
import { PageBanner } from "@/components/EventArt";

/** FACEMARK organiser overview (Azerbaijani only; organiser-facing). */
export default async function FacemarkPage() {
  await requireStaff();
  const [stats, program] = await Promise.all([organiserStats(), listProgram({ includeUnpublished: true })]);
  const sessions = program.filter((p) => p.kind === "session");
  const maxSession = Math.max(1, ...sessions.map((p) => stats.sessions.get(p.id) ?? 0));
  // In FACEMARK's audience-priority order, not by size.
  const order = new Map(ROLES.map((r, i) => [r.code, i]));
  const roles = [...stats.byRole].sort((a, b) => (order.get(a.role) ?? 99) - (order.get(b.role) ?? 99));
  const maxRole = Math.max(1, ...roles.map((r) => r.n));

  return (
    <div className="space-y-5">
      <PageBanner title="Ümumi baxış" subtitle="Qeydiyyat, görüşlər və panellərə maraq" />

      <section className="grid grid-cols-2 gap-3">
        <Kpi n={stats.totals.registered} label="Qeydiyyat" />
        <Kpi n={stats.totals.complete} label="Profili tam" />
        <Kpi n={stats.meetings.accepted} label="Qurulan əlaqə" />
        <Kpi n={stats.meetings.pending} label="Gözləyən sorğu" />
      </section>

      <section className="card">
        <h2 className="font-semibold text-navy">Sessiyalara maraq (“Mənim proqramım”)</h2>
        <ul className="mt-3 space-y-3">
          {sessions.map((p) => {
            const n = stats.sessions.get(p.id) ?? 0;
            return (
              <li key={p.id} className="text-sm">
                <div className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    <span className="text-xs font-semibold tabular-nums text-muted">{p.startsAt}</span> {p.title}
                    <span className="text-xs text-muted"> · {p.hall === "b3b4" ? "B3–B4" : p.hall === "auditorium" ? "Auditorium" : ""}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{n}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-bg">
                  <div className="h-2 rounded-full bg-orange" style={{ width: `${(n / maxSession) * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="grid gap-3">
        <div className="card">
          <h2 className="font-semibold text-navy">İştirakçılar hədəf qruplar üzrə</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {roles.length === 0 && <li className="text-muted">Hələ yoxdur.</li>}
            {roles.map((r) => (
              <li key={r.role}>
                <div className="flex justify-between">
                  <span>
                    {order.has(r.role) && r.role !== "other" && <span className="mr-1 text-xs text-muted">{(order.get(r.role) ?? 0) + 1}.</span>}
                    {label(ROLES, r.role, "az")}
                  </span>
                  <span className="font-semibold tabular-nums">{r.n}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-bg">
                  <div className="h-1.5 rounded-full bg-navy" style={{ width: `${(r.n / maxRole) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h2 className="font-semibold text-navy">Ən çox seçilən maraqlar</h2>
          <ul className="mt-3 space-y-1 text-sm">
            {stats.interests.length === 0 && <li className="text-muted">Hələ yoxdur.</li>}
            {stats.interests.slice(0, 10).map((i) => (
              <li key={i.code} className="flex justify-between">
                <span>{label(INTERESTS, i.code, "az")}</span>
                <span className="font-semibold tabular-nums">{i.n}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="card text-sm">
        <h2 className="font-semibold text-navy">Networking</h2>
        <p className="mt-2">
          Göndərilən sorğu: <strong>{stats.meetings.requests}</strong> · QR ilə tanışlıq: <strong>{stats.meetings.viaQr}</strong>
        </p>
      </section>
    </div>
  );
}

function Kpi({ n, label: text }: { n: number; label: string }) {
  return (
    <div className="card text-center">
      <p className="text-2xl font-bold text-navy tabular-nums">{n}</p>
      <p className="text-xs text-muted">{text}</p>
    </div>
  );
}
