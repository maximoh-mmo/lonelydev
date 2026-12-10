export async function triggerDeploy(env, fetchImpl = fetch) {
  const hookUrl = env?.CLOUDFLARE_DEPLOY_HOOK?.trim();
  if (!hookUrl) {
    throw new Error('Missing CLOUDFLARE_DEPLOY_HOOK secret');
  }

  const response = await fetchImpl(hookUrl, {
    method: 'POST',
    headers: {
      'User-Agent': 'lonelydev-scheduled-deploy-worker',
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      `Cloudflare deploy hook failed with HTTP ${response.status}${body ? `: ${body.slice(0, 300)}` : ''}`
    );
  }

  return response;
}

export default {
  async scheduled(controller, env) {
    const scheduledAt = new Date(controller.scheduledTime).toISOString();
    console.log(`Scheduled deploy triggered (${controller.cron}) at ${scheduledAt}`);

    const response = await triggerDeploy(env);
    console.log(`Cloudflare Pages deploy hook accepted (HTTP ${response.status})`);
  },
};
