import { afterEach, describe, expect, it, vi } from "vitest";
import { isNavigationSignal, logError, pathOnly } from "@/lib/log";

afterEach(() => vi.restoreAllMocks());

describe("server error log", () => {
  it("writes one tagged JSON line the monitor can count", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logError("action /people/[id]", Object.assign(new Error("boom"), { digest: "123" }), { path: "/people/x" });
    expect(spy).toHaveBeenCalledTimes(1);
    const line = JSON.parse(spy.mock.calls[0][0] as string);
    expect(line).toMatchObject({ tag: "bpf-error", where: "action /people/[id]", message: "boom", digest: "123", path: "/people/x" });
  });

  it("redirect() and notFound() are not counted as errors", () => {
    expect(isNavigationSignal({ digest: "NEXT_REDIRECT;replace;/home;307;" })).toBe(true);
    expect(isNavigationSignal({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" })).toBe(true);
    expect(isNavigationSignal(new Error("real"))).toBe(false);
  });

  it("drops the query string, which may carry tokens", () => {
    expect(pathOnly("/login/verify?next=%2Fc%2Fsecret")).toBe("/login/verify");
  });
});
