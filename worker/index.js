// Cloudflare Worker: serves the Vite build from static assets and keeps the data fresh.
// /data/enso-daily.json is proxied from the repo's main branch, which the GitHub Actions
// updater commits to daily, so this deployment never needs a redeploy just for new data.
// If GitHub is unreachable, the snapshot bundled at deploy time is served instead.
const DATA_PATH = '/data/enso-daily.json';
const UPSTREAM = 'https://raw.githubusercontent.com/He-RT/nino2026/main/public/data/enso-daily.json';
const DATA_TTL = 600; // seconds

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === DATA_PATH && (request.method === 'GET' || request.method === 'HEAD')) {
      try {
        const upstream = await fetch(UPSTREAM, { cf: { cacheTtl: DATA_TTL, cacheEverything: true } });
        if (upstream.ok) {
          return new Response(request.method === 'HEAD' ? null : upstream.body, {
            headers: {
              'content-type': 'application/json; charset=utf-8',
              'cache-control': `public, max-age=${DATA_TTL}`,
              'x-data-source': 'github-main',
            },
          });
        }
      } catch {
        // fall through to the bundled snapshot
      }
      const fallback = await env.ASSETS.fetch(request);
      const res = new Response(fallback.body, fallback);
      res.headers.set('x-data-source', 'bundled-snapshot');
      res.headers.set('cache-control', 'public, max-age=60');
      return res;
    }

    return env.ASSETS.fetch(request);
  },
};
