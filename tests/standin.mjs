// A stand-in of the API on 127.0.0.1: /v1 answers from the fixtures; /flaky/v1 answers each path's first call 429;
// /down/v1 answers 503. Each answer allows any origin, as the API does.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';

const here = new URL('.', import.meta.url).pathname;
const fixture = (name) => JSON.parse(readFileSync(`${here}fixtures/${name}.json`, 'utf8'));

export const apis = fixture('apis');
export const best = fixture('best-email-finder');
export const plans = fixture('plans-email-finder');
export const provider = fixture('provider-getprospect');

export async function standIn() {
  const calls = [];
  const seen = new Set();
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    calls.push(req.url);
    const send = (status, body, headers = {}) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Expose-Headers': 'retry-after',
        ...headers,
      });
      res.end(JSON.stringify(body));
    };
    let path = url.pathname;
    if (path.startsWith('/down/')) return send(503, {error: 'down for a test'});
    if (path.startsWith('/flaky/')) {
      path = path.slice('/flaky'.length);
      if (!seen.has(req.url)) { seen.add(req.url); return send(429, {error: 'too many calls'}, {'Retry-After': '1'}); }
    }
    const limit = Number(url.searchParams.get('limit') ?? 10);
    if (!(limit >= 1 && limit <= 50)) return send(400, {error: 'limit must be 1 or more and 50 or less'});
    if (path === '/v1/apis') return send(200, apis);
    let m = path.match(/^\/v1\/apis\/([^/]+)\/best$/);
    if (m) {
      if (m[1].toLowerCase() !== 'email-finder') return send(404, {error: `no API has the slug ${m[1]}`});
      return send(200, {...best, plans: best.plans.slice(0, limit)});
    }
    if (path === '/v1/plans') {
      const sort = url.searchParams.get('sort') ?? 'score';
      if (!['score', 'provider', 'price'].includes(sort)) return send(400, {error: 'sort must be one of: score, provider, price'});
      const api = url.searchParams.get('api');
      const one = api && apis.find((a) => a.slug === api.toLowerCase() || a.api.toLowerCase() === api.toLowerCase());
      if (api && !one) return send(404, {error: `no API has the slug or name ${api}`});
      // The fixture holds Employee email's plans alone: any other API finds none.
      let found = one && one.slug !== 'email-finder' ? [] : plans.plans;
      const q = url.searchParams.get('query')?.toLowerCase();
      if (q) found = found.filter((p) => q.split(/\s+/).every((w) => `${p.provider} ${p.plan}`.toLowerCase().includes(w)));
      const key = {score: (p) => -(p.score ?? -1), price: (p) => p.perThousand ?? Infinity, provider: (p) => p.provider}[sort];
      found = [...found].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
      const offset = Number(url.searchParams.get('offset') ?? 0);
      return send(200, {total: found.length, offset, ...(one && {sheetPage: one.sheetPage, bestPage: one.bestPage}),
        plans: found.slice(offset, offset + limit)});
    }
    m = path.match(/^\/v1\/providers\/([^/]+)$/);
    if (m) {
      if (m[1] !== 'getprospect') return send(404, {error: `no provider has the slug ${m[1]}`});
      const which = url.searchParams.get('plans') ?? 'all';
      if (which !== 'best') return send(400, {error: 'the stand-in gives plans=best alone'});
      return send(200, provider);
    }
    return send(404, {error: 'no such path'});
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {base: `http://127.0.0.1:${server.address().port}`, calls, close: () => server.close()};
}
