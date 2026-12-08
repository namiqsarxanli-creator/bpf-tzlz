import type { ProgramItem } from "@/db/schema";

type Slot = Pick<ProgramItem, "id" | "kind" | "startsAt" | "endsAt">;

/**
 * Whether a panel clashes in time with a panel the person picked. Covers both cases:
 * a panel not yet picked against the picked ones, and two picked panels against each other.
 * Times are "HH:MM", so string comparison orders them.
 */
export function clashesWithPicked(item: Slot, all: Slot[], picked: Set<string>): boolean {
  if (item.kind !== "session") return false;
  return all.some(
    (o) => o.id !== item.id && o.kind === "session" && picked.has(o.id) && o.startsAt < item.endsAt && item.startsAt < o.endsAt,
  );
}
