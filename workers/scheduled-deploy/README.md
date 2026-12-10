# Scheduled Deploy Worker

Triggers the Cloudflare Pages Deploy Hook for `maxheinze.com` on a Cloudflare Workers Cron Trigger (`43 5 * * MON,FRI`, i.e., **05:43 UTC every Monday and Friday**) without GitHub Actions' multi-hour cron queueing delays or 60-day inactivity auto-disable.

> Kept in `workers/scheduled-deploy/` rather than the repository root so `wrangler.toml` does not interfere with Cloudflare Pages' root build.

## Deploy with Wrangler CLI

Run from `workers/scheduled-deploy/`:

```bash
cd workers/scheduled-deploy
npx wrangler login
npx wrangler secret put CLOUDFLARE_DEPLOY_HOOK
npx wrangler deploy
```

Paste your Cloudflare Pages Deploy Hook URL when prompted by `wrangler secret put`.

## Alternative: Deploy from Cloudflare Dashboard (Git-connected)

1. In Cloudflare Dashboard, go to **Workers & Pages → Create → Workers → Import a repository**.
2. Select `maximoh-mmo/lonelydev` and set **Root directory** to `workers/scheduled-deploy`.
3. Under **Settings → Variables and Secrets**, add a **Secret** named `CLOUDFLARE_DEPLOY_HOOK` with your Cloudflare Pages Deploy Hook URL.
4. Deploy — the `43 5 * * MON,FRI` Cron Trigger is configured automatically from `wrangler.toml`.

## Test Locally

Create a local `.dev.vars` file (ignored by Git):

```bash
CLOUDFLARE_DEPLOY_HOOK=https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/<your-hook-id>
```

Then run:

```bash
npx wrangler dev --test-scheduled
```

In another terminal, trigger the scheduled handler manually:

```bash
curl "http://localhost:8787/__scheduled?cron=43+5+*+*+MON,FRI"
```

## After Deploying

Once the Worker is deployed and verified in Cloudflare Dashboard (**Workers & Pages → lonelydev-scheduled-deploy → Logs / Triggers**), remove the `schedule:` block from `.github/workflows/scheduled-build.yml` (keeping `workflow_dispatch:` for manual runs) so GitHub Actions does not trigger a second delayed rebuild.
