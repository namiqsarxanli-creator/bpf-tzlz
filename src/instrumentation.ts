import type { Instrumentation } from "next";
import { isNavigationSignal, logError, pathOnly } from "@/lib/log";

// Every server error (page render, server action, route handler) becomes one "bpf-error" log line.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (isNavigationSignal(err)) return;
  logError(`${context.routeType} ${context.routePath}`, err, { method: request.method, path: pathOnly(request.path) });
};
