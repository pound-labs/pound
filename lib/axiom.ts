// Axiom log shipper.
//
// Buffers structured log payloads in memory and flushes them to Axiom's
// ingest API in batches. Keeps the on-the-wire JSON shape identical to the
// payload the local logger writes to stdout/stderr — Axiom receives the
// exact same fields, including the existing `timestamp` field.
//
// AXIOM_API_KEY is required outside of dev: a missing key throws at import
// so misconfigured deploys fail loudly instead of dropping logs silently.

const AXIOM_DATASET = process.env.AXIOM_DATASET ?? "staging";
const AXIOM_URL = process.env.AXIOM_URL ?? "https://us-east-1.aws.edge.axiom.co";
const AXIOM_DEBUG = process.env.AXIOM_DEBUG === "1";
const DEV = process.env.NODE_ENV === "dev";

if (!DEV && !process.env.AXIOM_API_KEY) {
  throw new Error("AXIOM_API_KEY is required when NODE_ENV !== \"dev\"");
}
const AXIOM_API_KEY = process.env.AXIOM_API_KEY;

const FLUSH_INTERVAL_MS = 2000;
const MAX_BATCH = 100;
const REQUEST_TIMEOUT_MS = 10_000;

const enabled = Boolean(AXIOM_API_KEY);
const ingestUrl = `${AXIOM_URL}/v1/ingest/${encodeURIComponent(AXIOM_DATASET)}`;

if (enabled) {
  process.stderr.write(
    `axiom: shipper enabled dataset=${AXIOM_DATASET} url=${AXIOM_URL}\n`
  );
}

let buffer: Record<string, unknown>[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (buffer.length === 0) return;
  const batch = buffer;
  buffer = [];
  try {
    const res = await fetch(ingestUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${AXIOM_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(batch),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      // Write directly to stderr — never recurse back into the logger.
      process.stderr.write(
        `axiom.ingest_failed status=${res.status} body=${body.slice(0, 200)}\n`
      );
    } else if (AXIOM_DEBUG) {
      process.stderr.write(`axiom.ingest_ok count=${batch.length} status=${res.status}\n`);
    }
  } catch (err) {
    process.stderr.write(
      `axiom.ingest_error ${err instanceof Error ? err.message : String(err)}\n`
    );
  }
}

function scheduleFlush(): void {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, FLUSH_INTERVAL_MS);
}

export function shipToAxiom(payload: Record<string, unknown>): void {
  if (!enabled) return;
  buffer.push(payload);
  if (buffer.length >= MAX_BATCH) {
    void flush();
  } else {
    scheduleFlush();
  }
}

if (enabled) {
  const onSignal = (signal: "SIGTERM" | "SIGINT") => {
    void flush().finally(() => process.kill(process.pid, signal));
    process.removeListener(signal, onSignal);
  };
  process.on("beforeExit", () => {
    void flush();
  });
  process.on("SIGTERM", onSignal);
  process.on("SIGINT", onSignal);
}
