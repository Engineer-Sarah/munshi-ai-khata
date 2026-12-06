/**
 * Resilient Gemini invocation helper with configurable backoff, per-attempt timeout,
 * automatic model fallback, and friendly Roman Urdu error translation.
 */

export const PRIMARY_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_MODELS = [PRIMARY_MODEL, 'gemini-3.1-flash-lite'] as const;
export const RETRY_DELAYS_MS = [1000, 2000, 4000] as const;

export interface RetryStatusEvent {
  model: string;
  attempt: number;
  maxRetries: number;
  delayMs: number;
  isFallback: boolean;
  friendlyMessage: string;
}

export interface RetryOptions<T> {
  models?: readonly string[];
  delaysMs?: readonly number[];
  timeoutMs?: number;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (event: RetryStatusEvent) => void;
  invoke: (model: string) => Promise<T>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function withTimeout<T>(promise: Promise<T>, timeoutMs?: number): Promise<T> {
  if (!timeoutMs || timeoutMs <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('503 UNAVAILABLE: Request timed out'));
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

export function extractStatusCode(err: unknown): number | null {
  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    if (typeof obj.status === 'number') return obj.status;
    if (typeof obj.code === 'number') return obj.code;
    if (obj.error && typeof obj.error === 'object') {
      const nested = obj.error as Record<string, unknown>;
      if (typeof nested.code === 'number') return nested.code;
    }
  }
  const msg = extractErrorMessage(err);
  const match = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return match ? Number(match[1]) : null;
}

export function isRetryableGeminiError(err: unknown): boolean {
  const status = extractStatusCode(err);
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = extractErrorMessage(err).toUpperCase();
  return (
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('INTERNAL') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('OVERLOADED') ||
    msg.includes('TIMED OUT') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET') ||
    msg.includes('FETCH FAILED')
  );
}

/**
 * Translates any raw API/JSON/network error into a warm, friendly Roman Urdu message.
 */
export function toFriendlyRomanUrduError(err: unknown): string {
  const status = extractStatusCode(err);
  const upper = extractErrorMessage(err).toUpperCase();

  if (
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED')
  ) {
    return 'Abhi service par load zyada hai, baraye meherbani foran dobara bhejein. Aap ka text mehfooz hai.';
  }

  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED')) {
    return 'Abhi bohot zyada requests aa rahi hain, chand seconds ruk kar dobara koshish karein.';
  }

  if (status === 403 || upper.includes('PERMISSION_DENIED') || upper.includes('GEMINI_API_KEY')) {
    return 'Munshi ki AI service abhi tayyar nahi hai. Baraye meherbani API key settings check karein.';
  }

  if (upper.includes('NETWORK') || upper.includes('FETCH FAILED') || upper.includes('FAILED TO FETCH')) {
    return 'Internet connection mein masla aa raha hai. Connection check kar ke dobara bhejein.';
  }

  return 'Maaf kijiye, abhi jawab nahi mil saka. Baraye meherbani dobara koshish karein.';
}

/**
 * Executes a Gemini operation with retry + automatic fallback across models.
 */
export async function callWithRetryAndFallback<T>(options: RetryOptions<T>): Promise<{
  result: T;
  modelUsed: string;
}> {
  const models = options.models ?? FALLBACK_MODELS;
  const delays = options.delaysMs ?? RETRY_DELAYS_MS;
  const sleep = options.sleep ?? defaultSleep;

  let lastError: unknown;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const isFallback = mIdx > 0;
    const maxRetries = delays.length;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const result = await withTimeout(options.invoke(model), options.timeoutMs);
        return { result, modelUsed: model };
      } catch (err) {
        lastError = err;
        const retryable = isRetryableGeminiError(err);
        const status = extractStatusCode(err);

        if (!retryable && status !== 404) {
          throw err;
        }

        if (attempt < maxRetries && retryable) {
          const delayMs = delays[attempt];
          options.onRetry?.({
            model,
            attempt: attempt + 1,
            maxRetries,
            delayMs,
            isFallback,
            friendlyMessage: 'Dobara koshish kar raha hoon...',
          });
          if (delayMs > 0) await sleep(delayMs);
          continue;
        }

        if (mIdx < models.length - 1) {
          break;
        }
      }
    }
  }

  throw lastError;
}
