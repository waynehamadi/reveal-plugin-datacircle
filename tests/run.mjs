// node tests/run.mjs          the plugin's parts on a stand-in API: lines, every table, a 429, failures
// node tests/run.mjs --live   every table on the live API too
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import RevealDatacircle, {parseLine, table, perThousand} from '../datacircle.mjs';
import {standIn, apis, best, provider} from './standin.mjs';

const require = createRequire(import.meta.url);
const here = new URL('..', import.meta.url).pathname;
const live = process.argv.includes('--live');

let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 4).join('\n     ')}`);
  }
}
const rows = (html) => (html.match(/<tr>/g) ?? []).length - 1;
const caption = (html) => html.match(/<caption>(.*?)<\/caption>/)[1].replace(/<[^>]+>/g, '');
const message = async (p) => { try { await p; } catch (e) { return e.message; } return null; };

const stand = await standIn();
const v1 = `${stand.base}/v1`;

await test('datacircle.js is datacircle.mjs as build.mjs makes it, a factory of the plugin', () => {
  const before = readFileSync(`${here}datacircle.js`, 'utf8');
  execFileSync(process.execPath, [`${here}build.mjs`]);
  assert.equal(readFileSync(`${here}datacircle.js`, 'utf8'), before, 'run node build.mjs');
  const factory = require('../datacircle.js');
  assert.equal(typeof factory, 'function');
  assert.equal(factory().id, 'datacircle');
  assert.equal(typeof factory().init, 'function');
  assert.equal(RevealDatacircle().id, 'datacircle');
});

await test('a line reads its kind, its subject and its options', () => {
  assert.deepEqual(parseLine('best email-finder limit=5'), {kind: 'best', subject: 'email-finder', options: {limit: '5'}});
  assert.deepEqual(parseLine('best Employee email'), {kind: 'best', subject: 'Employee email', options: {}});
  assert.deepEqual(parseLine('plans api="Employee email" query=\'get prospect\' sort=price'),
    {kind: 'plans', subject: '', options: {api: 'Employee email', query: 'get prospect', sort: 'price'}});
  assert.deepEqual(parseLine('plans email-finder limit=3'), {kind: 'plans', subject: '', options: {api: 'email-finder', limit: '3'}});
  assert.deepEqual(parseLine('  Provider Bright Data limit=4 '), {kind: 'provider', subject: 'Bright Data', options: {limit: '4'}});
  assert.deepEqual(parseLine('apis'), {kind: 'apis', subject: '', options: {}});
  assert.deepEqual(parseLine('apis limit=3'), {kind: 'apis', subject: '', options: {limit: '3'}});
});

await test('a line the plugin can\'t read says why', () => {
  assert.throws(() => parseLine('cheapest email-finder'), /starts with best, plans, provider or apis/);
  assert.throws(() => parseLine('best email-finder sort=price'), /best takes limit, not sort/);
  assert.throws(() => parseLine('best'), /name the API, like best email-finder/);
  assert.throws(() => parseLine('provider'), /name the provider/);
  assert.throws(() => parseLine('provider hunter limit=0'), /limit is a whole number from 1/);
  assert.throws(() => parseLine('apis limit=ten'), /limit is a whole number from 1/);
  assert.throws(() => parseLine('apis everything'), /apis takes nothing after it but limit/);
  assert.throws(() => parseLine('plans email-finder api=phone-finder'), /give the API once/);
});

await test('best: the best plans of an API, by slug or by name, as many as limit asks', async () => {
  let html = await table(v1, parseLine('best email-finder limit=5'));
  assert.equal(rows(html), 5);
  assert.equal(caption(html), 'The best Employee email APIs. Scores and prices from Datacircle.');
  assert.ok(html.includes(`<a href="${best.bestPage}"`));
  const p = best.plans[0];
  assert.ok(html.includes(`<td>1</td><td><a href="${p.page}" target="_blank" rel="noopener">${p.provider}</a></td>` +
    `<td>${p.plan}</td><td>${p.score}</td><td>${perThousand(p.perThousand)}</td>`));
  html = await table(v1, parseLine('best Employee email'));
  assert.equal(rows(html), 10);
  assert.ok(stand.calls.includes('/v1/apis/email-finder/best?limit=5'));
  assert.ok(stand.calls.includes('/v1/apis/email-finder/best'), 'no limit given, none asked');
});

await test('plans: a search, sorted, with its API column when it spans every API', async () => {
  let html = await table(v1, parseLine('plans email-finder sort=price limit=4'));
  assert.equal(rows(html), 4);
  assert.equal(caption(html), 'Employee email API plans, cheapest first. Scores and prices from Datacircle.');
  assert.ok(!html.includes('<th>API</th>'));
  html = await table(v1, parseLine('plans query=getprospect limit=3'));
  assert.equal(caption(html), 'API plans, best first. Scores and prices from Datacircle.');
  assert.ok(html.includes('<th>API</th>'));
  assert.ok(stand.calls.includes('/v1/plans?api=email-finder&sort=price&limit=4'));
  assert.ok(stand.calls.includes('/v1/plans?query=getprospect&limit=3'));
});

await test('provider: its best plan on each API alone (plans=best), by slug or name, cut to limit', async () => {
  let html = await table(v1, parseLine('provider GetProspect'));
  assert.equal(rows(html), provider.apis.length);
  assert.equal(caption(html), 'GetProspect on every API it sells. Ranks and scores from Datacircle.');
  const a = provider.apis[0];
  assert.ok(html.includes(`<td><a href="${a.bestPage}" target="_blank" rel="noopener">${a.api}</a></td><td>${a.rank}</td>`));
  html = await table(v1, parseLine('provider getprospect limit=3'));
  assert.equal(rows(html), 3);
  assert.equal(caption(html), `GetProspect on every API it sells, the first 3 of ${provider.apis.length}. Ranks and scores from Datacircle.`);
  assert.deepEqual(stand.calls.filter((c) => c.startsWith('/v1/providers/')), ['/v1/providers/getprospect?plans=best']);
});

await test('apis: every API with its best plan, 10 rows unless limit says', async () => {
  let html = await table(v1, parseLine('apis'));
  assert.equal(rows(html), 10);
  assert.equal(caption(html), `Every GTM API and its best plan, the first 10 of ${apis.length}. Scores and prices from Datacircle.`);
  html = await table(v1, parseLine(`apis limit=${apis.length + 5}`));
  assert.equal(rows(html), apis.length);
  assert.equal(caption(html), 'Every GTM API and its best plan. Scores and prices from Datacircle.');
});

await test('each answer is asked once', async () => {
  const before = stand.calls.length;
  await table(v1, parseLine('apis limit=3'));
  await table(v1, parseLine('provider getprospect'));
  assert.equal(stand.calls.length, before);
});

await test('a refused call gives the API\'s words; a name no API has says so', async () => {
  assert.equal(await message(table(v1, parseLine('best phone-finder-x'))), 'no API has the slug phone-finder-x');
  assert.equal(await message(table(v1, parseLine('plans email-finder sort=cheap'))), 'sort must be one of: score, provider, price');
  assert.equal(await message(table(v1, parseLine('best Some API'))), 'no API has the name Some API');
  assert.equal(await message(table(v1, parseLine('provider Nobody Inc'))), 'no provider has the slug nobody-inc');
});

await test('after a 429 it waits Retry-After and calls again', async () => {
  const t0 = Date.now();
  const html = await table(`${stand.base}/flaky/v1`, parseLine('best email-finder limit=2'));
  assert.equal(rows(html), 2);
  assert.ok(Date.now() - t0 >= 1000);
});

await test('an API down fails as no mistake of the slide, and is asked again next time', async () => {
  const e = await table(`${stand.base}/down/v1`, parseLine('apis')).catch((e) => e);
  assert.equal(e.constructor.name, 'Error');
  assert.match(e.message, /answered 503/);
  const n = stand.calls.filter((c) => c === '/down/v1/apis').length;
  await table(`${stand.base}/down/v1`, parseLine('apis')).catch(() => {});
  assert.ok(stand.calls.filter((c) => c === '/down/v1/apis').length > n);
});

await test('prices read as people write them', () => {
  assert.equal(perThousand(7.98), '$7.98');
  assert.equal(perThousand(1234.5), '$1,234.50');
  assert.equal(perThousand(0.0166), '$0.0166');
  assert.equal(perThousand(0), '$0');
  assert.equal(perThousand(null), '–');
});

stand.close();

if (live) {
  const API = 'https://api.datacircle.dev/v1';
  await test('live: every kind of table', async () => {
    for (const line of ['best email-finder limit=3', 'plans "Employee email" sort=price limit=3', 'provider Bright Data limit=3',
      'apis limit=3']) {
      const html = await table(API, parseLine(line));
      assert.equal(rows(html), 3, line);
      console.log(`     ${line} | ${caption(html)} | ${html.match(/<tbody><tr>(.*?)<\/tr>/)[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`);
    }
    assert.equal(await message(table(API, parseLine('best no-such-api'))), 'no API has the slug no-such-api');
  });
}

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
