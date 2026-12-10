import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { triggerDeploy } from './index.js';

test('triggerDeploy throws when CLOUDFLARE_DEPLOY_HOOK is missing', async () => {
  await assert.rejects(
    () => triggerDeploy({}, () => { throw new Error('fetch should not be called'); }),
    /Missing CLOUDFLARE_DEPLOY_HOOK secret/
  );
});

test('triggerDeploy sends POST to deploy hook and succeeds on 2xx', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200 };
  };

  const hook = 'https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/test-id';
  const res = await triggerDeploy({ CLOUDFLARE_DEPLOY_HOOK: `  ${hook}  ` }, fakeFetch);

  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, hook);
  assert.equal(calls[0].init.method, 'POST');
});

test('triggerDeploy throws with HTTP status and body excerpt on non-2xx', async () => {
  const fakeFetch = async () => ({
    ok: false,
    status: 404,
    text: async () => 'hook not found',
  });

  await assert.rejects(
    () => triggerDeploy({ CLOUDFLARE_DEPLOY_HOOK: 'https://example.com/hook' }, fakeFetch),
    /HTTP 404: hook not found/
  );
});

test('scheduled handler invokes triggerDeploy via global fetch', async () => {
  const originalFetch = globalThis.fetch;
  let calledUrl = null;
  globalThis.fetch = async (url) => {
    calledUrl = url;
    return { ok: true, status: 200 };
  };

  try {
    await worker.scheduled(
      { cron: '43 5 * * MON,FRI', scheduledTime: Date.parse('2026-12-11T05:43:00Z') },
      { CLOUDFLARE_DEPLOY_HOOK: 'https://example.com/hook' }
    );
    assert.equal(calledUrl, 'https://example.com/hook');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
