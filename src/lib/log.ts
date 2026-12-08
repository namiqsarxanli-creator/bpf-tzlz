/**
 * One JSON line per server error, tagged "bpf-error", so the server monitor can count them
 * in `docker logs` and alert. Never logs query strings, cookies, form data or e-mail addresses.
 */
export function logError(where: string, err: unknown, extra: Record<string, string | undefined> = {}) {
  const message = (err instanceof Error ? err.message : String(err)).slice(0, 300);
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : undefined;
  console.error(JSON.stringify({ tag: "bpf-error", at: new Date().toISOString(), where, message, digest, ...extra }));
}

/** Next.js throws these on purpose for redirect() and notFound(); they are not errors. */
export function isNavigationSignal(err: unknown): boolean {
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : "";
  return digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK") || digest === "NEXT_NOT_FOUND";
}

/** "/c/abc?x=1" -> "/c/abc": drop the query string, it may carry tokens. */
export function pathOnly(path: string): string {
  return path.split("?")[0].slice(0, 200);
}
