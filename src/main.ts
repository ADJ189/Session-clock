// Aurihour (formerly Session Clock) entry point
import { initSentryEarly, captureAnonymousException } from "./telemetry/sentry";
import { bootSessionClock, readiness } from "./app/bootstrap";

// Embedded early init (no-op when Privacy Mode or Sentry toggle is off)
initSentryEarly();

function handleBootFailure(err: unknown) {
  readiness.bootStage = "boot-failed";
  window.__bootStage = "boot-failed";
  console.error("Session Clock failed to start:", err);
  captureAnonymousException(err);
  const reason = err instanceof Error ? err.message : String(err);
  if (window.__scBootFail) {
    window.__scBootFail(reason, true);
  } else {
    window.__bootFailed = true;
  }
}

bootSessionClock().catch(handleBootFailure);
