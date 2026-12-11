import {
  parseRobots,
  robotsAllows,
  type PublisherRobots,
} from './publisher-resolver.js';
import type { HttpClient, HttpRequestInit, HttpResponse } from './types.js';

export const DEFAULT_DISCOVERY_REQUEST_BUDGET = 500;
export const DEFAULT_DISCOVERY_DEADLINE_MS = 300_000;
const MAX_DISCOVERY_REQUEST_BUDGET = 1_000;
const MAX_DISCOVERY_DEADLINE_MS = 600_000;

export class DiscoveryRequestLimitError extends Error {
  readonly code = 'discovery-request-budget-exhausted';
  constructor() {
    super('Discovery stopped after reaching its total HTTP request budget.');
    this.name = 'DiscoveryRequestLimitError';
  }
}

export class DiscoveryDeadlineError extends Error {
  readonly code = 'discovery-deadline-exceeded';
  constructor() {
    super('Discovery stopped after reaching its deadline.');
    this.name = 'DiscoveryDeadlineError';
  }
}

export class DiscoveryRobotsDeniedError extends Error {
  readonly code = 'discovery-robots-denied';
  constructor(url: string) {
    super(`robots.txt disallows ${url}`);
    this.name = 'DiscoveryRobotsDeniedError';
  }
}

export interface DiscoveryHttpOptions {
  requestBudget?: number;
  deadlineMs?: number;
  robotsPolicy?: HttpRequestInit['policy'];
  now?: () => number;
  wait?: (milliseconds: number, signal: AbortSignal) => Promise<void>;
}

export interface DiscoveryHttpSnapshot {
  requests: number;
  requestBudget: number;
  budgetExhausted: boolean;
  deadlineExceeded: boolean;
}

/** Per-discovery policy wrapper. All robots and resource requests use the original outbound client. */
export function createDiscoveryHttpClient(
  client: HttpClient,
  options: DiscoveryHttpOptions = {}
): {
  httpClient: HttpClient;
  signal: AbortSignal;
  snapshot: () => DiscoveryHttpSnapshot;
  close: () => void;
} {
  const budget = boundedInteger(
    options.requestBudget,
    DEFAULT_DISCOVERY_REQUEST_BUDGET,
    MAX_DISCOVERY_REQUEST_BUDGET
  );
  const deadlineMs = boundedInteger(
    options.deadlineMs,
    DEFAULT_DISCOVERY_DEADLINE_MS,
    MAX_DISCOVERY_DEADLINE_MS
  );
  const now = options.now ?? Date.now;
  const wait = options.wait ?? cancellableWait;
  const deadlineAt = now() + deadlineMs;
  const deadline = new AbortController();
  let deadlineExceeded = false;
  const timer = setTimeout(() => {
    deadlineExceeded = true;
    deadline.abort(new DiscoveryDeadlineError());
  }, deadlineMs);
  timer.unref?.();
  const rules = new Map<string, Promise<PublisherRobots | null>>();
  const lastStart = new Map<string, number>();
  const lanes = new Map<string, Promise<void>>();
  let requests = 0;
  let budgetExhausted = false;
  let closed = false;

  const snapshot = (): DiscoveryHttpSnapshot => ({
    requests,
    requestBudget: budget,
    budgetExhausted,
    deadlineExceeded,
  });
  const combined = (incoming?: AbortSignal | null): AbortSignal =>
    incoming ? AbortSignal.any([deadline.signal, incoming]) : deadline.signal;
  const check = (signal: AbortSignal): void => {
    if (!closed && (now() >= deadlineAt || deadline.signal.aborted)) {
      deadlineExceeded = true;
      throw new DiscoveryDeadlineError();
    }
    if (closed) throw new Error('discovery HTTP client is closed');
    if (signal.aborted)
      throw signal.reason ?? new Error('discovery request aborted');
  };

  async function start(
    url: URL,
    signal: AbortSignal,
    isRobots = false
  ): Promise<void> {
    const origin = url.origin;
    let release!: () => void;
    const previous = lanes.get(origin) ?? Promise.resolve();
    const gate = new Promise<void>((resolve) => (release = resolve));
    lanes.set(
      origin,
      previous.then(() => gate)
    );
    await previous;
    try {
      check(signal);
      const originRules = isRobots ? null : rules.get(origin);
      const delayMs = originRules ? (await originRules)?.crawlDelayMs ?? 0 : 0;
      const due = (lastStart.get(origin) ?? -delayMs) + delayMs;
      const delay = Math.max(0, due - now());
      if (delay) await wait(delay, signal);
      check(signal);
      if (requests >= budget) {
        budgetExhausted = true;
        throw new DiscoveryRequestLimitError();
      }
      requests += 1;
      lastStart.set(origin, now());
    } finally {
      release();
    }
  }

  async function fetchRobots(
    origin: string,
    signal: AbortSignal
  ): Promise<PublisherRobots | null> {
    const pending = rules.get(origin);
    if (pending) return pending;
    let load!: Promise<PublisherRobots | null>;
    load = (async () => {
      const url = new URL('/robots.txt', origin);
      await start(url, signal, true);
      let initialHook = true;
      try {
        const response = await raceAbort(
          client.fetch(url.toString(), {
            headers: {
              'User-Agent': 'civic-pipeline/0.1 (civic intelligence POC)',
            },
            signal,
            policy: {
              ...options.robotsPolicy,
              allowPublicCrossOriginRedirects: true,
              beforeRequest: async (hop, hopSignal) => {
                if (initialHook && sameUrl(hop, url.toString())) {
                  initialHook = false;
                  return;
                }
                await start(new URL(hop), hopSignal ?? signal, true);
              },
            },
          }),
          signal
        );
        return response.ok
          ? parseRobots(await response.text(), url.toString())
          : null;
      } catch (error) {
        if (deadline.signal.aborted || error instanceof DiscoveryDeadlineError)
          deadlineExceeded = true;
        if (
          signal.aborted ||
          deadline.signal.aborted ||
          error instanceof DiscoveryDeadlineError ||
          error instanceof DiscoveryRequestLimitError
        )
          throw error;
        return null;
      }
    })().catch((error: unknown) => {
      if (rules.get(origin) === load) rules.delete(origin);
      throw error;
    });
    rules.set(origin, load);
    return load;
  }

  async function authorize(
    urlText: string,
    incoming?: AbortSignal,
    isRobots = false
  ): Promise<void> {
    const signal = combined(incoming);
    check(signal);
    let url: URL;
    try {
      url = new URL(urlText);
    } catch {
      throw new Error(`discovery URL is malformed: ${urlText}`);
    }
    if (!isRobots) {
      const robots = await fetchRobots(url.origin, signal);
      if (robots && !robotsAllows(robots, `${url.pathname}${url.search}`))
        throw new DiscoveryRobotsDeniedError(url.toString());
    }
    await start(url, signal);
  }

  const httpClient: HttpClient = {
    validate: client.validate?.bind(client),
    async isAllowed(value: string, incoming?: AbortSignal): Promise<boolean> {
      const url = new URL(value);
      const robots = await fetchRobots(url.origin, combined(incoming));
      return !robots || robotsAllows(robots, `${url.pathname}${url.search}`);
    },
    async fetch(
      input: string,
      init: HttpRequestInit = {}
    ): Promise<HttpResponse> {
      const signal = combined(init.signal);
      const originalHook = init.policy?.beforeRequest;
      await authorize(input, signal, new URL(input).pathname === '/robots.txt');
      let initialHook = true;
      const policy = {
        ...init.policy,
        beforeRequest: async (hop: string, hopSignal?: AbortSignal) => {
          if (initialHook && sameUrl(hop, input)) {
            initialHook = false;
            await originalHook?.(hop, hopSignal ?? signal);
            return;
          }
          await originalHook?.(hop, hopSignal ?? signal);
          await authorize(
            hop,
            hopSignal ?? signal,
            new URL(input).pathname === '/robots.txt'
          );
        },
      };
      try {
        return await raceAbort(
          client.fetch(input, { ...init, signal, policy }),
          signal
        );
      } catch (error) {
        if (deadline.signal.aborted) deadlineExceeded = true;
        throw error;
      }
    },
  };

  return {
    httpClient,
    signal: deadline.signal,
    snapshot,
    close: () => {
      closed = true;
      clearTimeout(timer);
      deadline.abort(new Error('discovery HTTP client is closed'));
    },
  };
}

function boundedInteger(
  value: number | undefined,
  fallback: number,
  maximum: number
): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(maximum, Math.max(1, Math.floor(value)));
}

function raceAbort<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    operation.catch(() => undefined);
    return Promise.reject(
      signal.reason ?? new Error('discovery request aborted')
    );
  }
  return new Promise<T>((resolve, reject) => {
    const abort = () =>
      reject(signal.reason ?? new Error('discovery request aborted'));
    signal.addEventListener('abort', abort, { once: true });
    operation.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', abort);
    });
  });
}

function sameUrl(left: string, right: string): boolean {
  try {
    const a = new URL(left);
    const b = new URL(right);
    return a.href === b.href;
  } catch {
    return left === right;
  }
}

function cancellableWait(
  milliseconds: number,
  signal: AbortSignal
): Promise<void> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, milliseconds);
    function done(): void {
      signal.removeEventListener('abort', aborted);
      resolve();
    }
    function aborted(): void {
      clearTimeout(timer);
      signal.removeEventListener('abort', aborted);
      reject(signal.reason ?? new Error('discovery wait aborted'));
    }
    signal.addEventListener('abort', aborted, { once: true });
  });
}
