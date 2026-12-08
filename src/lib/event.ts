/** Event-wide Qmeter page (from FACEMARK, 27 Nov 2026). A panel's own link, if set, wins. */
export const EVENT_QMETER_URL = process.env.QMETER_URL || "https://event.qmeter.net/visitor/ufatzt";

export function qmeterFor(item: { qmeterUrl: string }): string {
  return item.qmeterUrl || EVENT_QMETER_URL;
}
