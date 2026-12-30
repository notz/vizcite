import type { JobRow } from "./queue";

export type JobContext = {
  job: JobRow;
  /** Update the job's progress JSON (shown in UIs). */
  progress: (p: Record<string, unknown>) => Promise<void>;
  /** True when the job was cancelled, timed out or is no longer owned by this attempt; long handlers should check periodically. */
  isCancelled: () => Promise<boolean>;
  /** Aborted when the attempt times out. Pass it to fetch/SDK calls; `isCancelled()` also turns true. */
  signal: AbortSignal;
  log: (...args: unknown[]) => void;
};

export type JobHandler<P = Record<string, unknown>> = {
  type: string;
  /** Max jobs of this type running at once in this process. */
  concurrency?: number;
  /** Per-attempt timeout in ms (default 15 min). */
  timeoutMs?: number;
  /** When false, failures are never retried (e.g. billed external calls). */
  retryable?: boolean;
  run: (payload: P, ctx: JobContext) => Promise<unknown>;
  /** Runs before a manual retry of a failed job (e.g. to reset state `run` would skip); return false to refuse the retry. */
  onRetry?: (payload: P) => Promise<boolean | void>;
};

export type Schedule = {
  /** Unique name, also used as dedupe key prefix. */
  name: string;
  /** Cron expression (UTC). */
  cron: string;
  /** Called on each tick; usually enqueues jobs. */
  tick: () => Promise<void>;
};
