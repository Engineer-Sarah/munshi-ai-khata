import test from 'node:test';
import assert from 'node:assert/strict';
import {
  callWithRetryAndFallback,
  isRetryableGeminiError,
  toFriendlyRomanUrduError,
} from './geminiRetry';

test('retries up to 3 times with 1s, 2s, 4s exponential backoff on 503/429/500 errors', async () => {
  const sleepCalls: number[] = [];
  let attempts = 0;

  const { result, modelUsed } = await callWithRetryAndFallback({
    sleep: async (ms) => {
      sleepCalls.push(ms);
    },
    invoke: async (model) => {
      attempts++;
      if (attempts === 1) throw new Error('503 UNAVAILABLE: high demand');
      if (attempts === 2) throw new Error('429 RESOURCE_EXHAUSTED');
      if (attempts === 3) throw new Error('500 INTERNAL');
      return `ok-${model}`;
    },
  });

  assert.equal(result, 'ok-gemini-4-hydrogen');
  assert.equal(modelUsed, 'gemini-4-hydrogen');
  assert.deepEqual(sleepCalls, [1000, 2000, 4000]);
});

test('falls back immediately to fast second model on timeout or overload when delaysMs is empty', async () => {
  const modelsTried: string[] = [];

  const { result, modelUsed } = await callWithRetryAndFallback({
    models: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
    delaysMs: [],
    timeoutMs: 30,
    invoke: async (model) => {
      modelsTried.push(model);
      if (model === 'gemini-4-hydrogen') {
        await new Promise((r) => setTimeout(r, 120));
      }
      return 'fast-fallback-ok';
    },
  });

  assert.equal(result, 'fast-fallback-ok');
  assert.equal(modelUsed, 'gemini-3.1-flash-lite');
  assert.deepEqual(modelsTried, ['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);
});

test('does not retry non-retryable 400 client validation errors', async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      callWithRetryAndFallback({
        sleep: async () => {},
        invoke: async () => {
          calls++;
          throw Object.assign(new Error('Invalid audio payload'), { status: 400 });
        },
      }),
    /Invalid audio payload/,
  );
  assert.equal(calls, 1);
});

test('toFriendlyRomanUrduError never leaks raw JSON or internal status traces', () => {
  const raw503 = new Error(
    '{"error":{"code":503,"message":"The model is overloaded. Please try again later.","status":"UNAVAILABLE"}}',
  );
  const friendly503 = toFriendlyRomanUrduError(raw503);
  assert.ok(!friendly503.includes('{'));
  assert.ok(!friendly503.includes('UNAVAILABLE'));
  assert.ok(friendly503.includes('mehfooz hai'));

  assert.equal(isRetryableGeminiError(raw503), true);
  assert.equal(isRetryableGeminiError(new Error('429 Too Many Requests')), true);
  assert.equal(isRetryableGeminiError(new Error('500 Internal Server Error')), true);
});
