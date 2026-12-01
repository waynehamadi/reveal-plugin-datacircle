/*!
 * Datacircle for reveal.js: tables of Datacircle's API scores and prices in your slides,
 * from the open API at https://api.datacircle.dev/v1, with no key.
 * https://datacircle.dev | MIT License
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RevealDatacircle = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const API = 'https://api.datacircle.dev/v1';
  const HOME = 'https://datacircle.dev';
  const KINDS = {
    best: ['limit'],
    plans: ['api', 'query', 'sort', 'limit', 'offset'],
    provider: ['limit'],
    apis: ['limit'],
  };
  const ORDER = {score: 'best first', price: 'cheapest first', provider: 'by provider'};
  // Rows of a provider or apis table when the line gives no limit: the API sends them all, a slide shows these.
  const ROWS = 10;
  // In the print view, the deck waits this long at most for its tables before it lays out its pages.
  const PRINT_WAIT = 20000;
  const STYLE = '.reveal table.datacircle{font-size:.5em}' +
    '.reveal table.datacircle caption{font-size:.8em;padding-bottom:.4em}' +
    '.reveal table.datacircle th{white-space:nowrap}' +
    '.reveal div.datacircle+div.datacircle{margin-top:.8em}' +
    '.reveal .datacircle-error,.reveal p.datacircle{font-size:.5em}';

  // A mistake of the slide: a line the plugin can't read, or a call the API refused (a 4xx) with its words.
  class Mistake extends Error {}

  // ---- Reading the slides ----

  // One line: a kind, its subject, then key=value options.
  // best email-finder limit=5 | plans api="Employee email" sort=price | provider Bright Data | apis
  function parseLine(line) {
    const tokens = /(\w+)=(?:"([^"]*)"|'([^']*)'|(\S+))|"([^"]*)"|'([^']*)'|(\S+)/g;
    const words = [];
    const options = {};
    let m;
    while ((m = tokens.exec(line))) {
      if (m[1] !== undefined) options[m[1]] = firstDefined(m[2], m[3], m[4]);
      else words.push(firstDefined(m[5], m[6], m[7]));
    }
    const said = '"' + line.trim() + '": ';
    const kind = (words.shift() || '').toLowerCase();
    if (!(kind in KINDS)) throw new Mistake(said + 'a line starts with best, plans, provider or apis.');
    const subject = words.join(' ');
    for (const key in options) {
      if (!KINDS[kind].includes(key)) throw new Mistake(said + kind + ' takes ' + KINDS[kind].join(', ') + ', not ' + key + '.');
    }
    if ((kind === 'provider' || kind === 'apis') && options.limit !== undefined && !/^[1-9]\d*$/.test(options.limit)) {
      throw new Mistake(said + 'limit is a whole number from 1.');
    }
    if (kind === 'plans' && subject) {
      if (options.api) throw new Mistake(said + 'give the API once.');
      options.api = subject;
    } else if ((kind === 'best' || kind === 'provider') && !subject) {
      throw new Mistake(said + 'name the ' + (kind === 'best' ? 'API, like best email-finder.' : 'provider, like provider bright-data.'));
    } else if (kind === 'apis' && subject) {
      throw new Mistake(said + 'apis takes nothing after it but limit.');
    }
    return {kind, subject: kind === 'plans' ? '' : subject, options};
  }

  function firstDefined(...values) {
    return values.find((v) => v !== undefined);
  }

  // The places of a deck that ask for tables, each made a placeholder that fill() fills once the API answers:
  // an element with data-datacircle="<line>", and a code block of class datacircle (```datacircle in a Markdown
  // slide), which becomes one placeholder a line.
  function placeholders(root) {
    for (const code of root.querySelectorAll('pre > code.datacircle, pre > code.language-datacircle')) {
      const pre = code.parentNode;
      const block = document.createElement('div');
      // The block keeps what the slide gave its code: a fragment's class and index, a style.
      for (const c of pre.classList) if (c !== 'code-wrapper') block.classList.add(c);
      block.classList.add('datacircle-block');
      for (const a of pre.attributes) if (a.name === 'style' || a.name.startsWith('data-')) block.setAttribute(a.name, a.value);
      for (const line of code.textContent.split('\n')) {
        if (!line.trim()) continue;
        const el = document.createElement('div');
        el.setAttribute('data-datacircle', line.trim());
        block.appendChild(el);
      }
      pre.parentNode.replaceChild(block, pre);
    }
    const els = Array.from(root.querySelectorAll('[data-datacircle]'));
    for (const el of els) {
      el.classList.add('datacircle');
      if (!el.innerHTML.trim()) el.innerHTML = credit(HOME);
    }
    return els;
  }

  // ---- The API ----

  const cache = {};

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function get(base, path) {
    const url = base + path;
    if (!cache[url]) {
      cache[url] = fetchJson(url).catch((e) => {
        delete cache[url];
        throw e;
      });
    }
    return cache[url];
  }

  async function fetchJson(url) {
    for (let attempt = 1; ; attempt++) {
      let res;
      try {
        res = await fetch(url, {headers: {Accept: 'application/json'}});
      } catch (e) {
        if (attempt < 2) { await sleep(2000); continue; }
        throw new Error('GET ' + url + ' failed: ' + e.message);
      }
      if (res.status === 429 && attempt < 3) {
        const wait = Number(res.headers.get('retry-after'));
        await sleep(1000 * Math.min(wait > 0 ? wait : 5, 60));
        continue;
      }
      if (res.status >= 500 && attempt < 2) { await sleep(2000); continue; }
      const body = await res.text();
      let json;
      try { json = JSON.parse(body); } catch (e) { json = undefined; }
      if (res.ok && json !== undefined) return json;
      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        throw new Mistake((json && json.error) || 'GET ' + url + ' answered ' + res.status);
      }
      throw new Error('GET ' + url + ' answered ' + res.status);
    }
  }

  function query(options, keys) {
    const parts = [];
    for (const k of keys) {
      const v = options[k];
      if (v !== undefined && v !== '') parts.push(k + '=' + encodeURIComponent(v));
    }
    return parts.length ? '?' + parts.join('&') : '';
  }

  function slugify(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  // An API by its slug, like email-finder, or its name, like Employee email.
  async function apiSlug(base, api) {
    if (/^[A-Za-z0-9-]+$/.test(api)) return api;
    const want = api.toLowerCase();
    const found = (await get(base, '/apis')).find((a) => a.api.toLowerCase() === want || a.slug === want);
    if (!found) throw new Mistake('no API has the name ' + api);
    return found.slug;
  }

  // ---- The tables ----

  async function table(base, t) {
    if (t.kind === 'best') {
      const slug = await apiSlug(base, t.subject);
      const best = await get(base, '/apis/' + encodeURIComponent(slug) + '/best' + query(t.options, ['limit']));
      return planTable(best.plans, 'The best ' + best.api + ' APIs.', best.bestPage || best.sheetPage, false);
    }
    if (t.kind === 'plans') {
      const found = await get(base, '/plans' + query(t.options, KINDS.plans));
      const order = ORDER[t.options.sort || 'score'] || 'best first';
      const one = t.options.api && found.plans.length ? found.plans[0].api : '';
      return planTable(found.plans, (one ? one + ' API plans, ' : 'API plans, ') + order + '.',
        (t.options.api && found.sheetPage) || HOME, !t.options.api);
    }
    const rows = Number(t.options.limit || ROWS);
    if (t.kind === 'provider') {
      // Each API gives the provider's best plan there alone: the table shows no other.
      const p = await get(base, '/providers/' + encodeURIComponent(slugify(t.subject)) + '?plans=best');
      return wrap(escape(p.provider) + ' on every API it sells' + more(p.apis, rows) + '. Ranks and scores from ' +
        link(HOME, 'Datacircle') + '.',
      ['API', 'Rank', 'Best plan', 'Score', '$ per 1,000'],
      p.apis.slice(0, rows).map((a) => {
        const top = (a.plans || [])[0];
        return '<tr><td>' + link(a.bestPage || a.sheetPage, a.api) + '</td><td>' + dash(a.rank) + '</td><td>' +
          (top ? link(top.page, top.plan) : '–') + '</td><td>' + dash(top && top.score) + '</td><td>' +
          (top ? perThousand(top.perThousand) : '–') + '</td></tr>';
      }));
    }
    const apis = await get(base, '/apis');
    return wrap('Every GTM API and its best plan' + more(apis, rows) + '. Scores and prices from ' +
      link(HOME, 'Datacircle') + '.',
    ['API', 'Plans', 'Providers', 'Best plan', 'Score', '$ per 1,000'],
    apis.slice(0, rows).map((a) => '<tr><td>' + link(a.sheetPage, a.api) + '</td><td>' + dash(a.plans) + '</td><td>' +
      dash(a.providers) + '</td><td>' + (a.best ? link(a.bestPage || a.sheetPage, a.best.provider + ' ' + a.best.plan) : '–') +
      '</td><td>' + dash(a.best && a.best.score) + '</td><td>' + (a.best ? perThousand(a.best.perThousand) : '–') +
      '</td></tr>'));
  }

  // ", the first 10 of 65" when the table shows only some rows.
  function more(all, rows) {
    return all.length > rows ? ', the first ' + rows + ' of ' + all.length : '';
  }

  function planTable(plans, caption, page, showApi) {
    return wrap(escape(caption) + ' Scores and prices from ' + link(page, 'Datacircle') + '.',
      ['Rank'].concat(showApi ? ['API'] : [], ['Provider', 'Plan', 'Score', '$ per 1,000']),
      plans.map((p) => '<tr><td>' + dash(p.rank) + '</td>' + (showApi ? '<td>' + escape(p.api) + '</td>' : '') +
        '<td>' + link(p.page, p.provider) + '</td><td>' + escape(p.plan) + '</td><td>' + dash(p.score) +
        '</td><td>' + perThousand(p.perThousand) + '</td></tr>'));
  }

  function wrap(caption, heads, rows) {
    return '<table class="datacircle"><caption>' + caption + '</caption><thead><tr>' +
      heads.map((h) => '<th>' + escape(h) + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }

  function credit(page) {
    return '<p class="datacircle">See the scores and prices on ' + link(page, 'Datacircle') + '.</p>';
  }

  function link(href, text) {
    return href ? '<a href="' + escape(href) + '" target="_blank" rel="noopener">' + escape(text) + '</a>' : escape(text);
  }

  function dash(v) {
    return v === null || v === undefined ? '–' : escape(v);
  }

  // The price of 1,000 results: "$7.98", "$0.0166", "$0", or "–" when unknown.
  function perThousand(n) {
    if (n === null || n === undefined) return '–';
    if (n === 0) return '$0';
    const digits = n < 0.1 ? 4 : 2;
    return '$' + n.toLocaleString('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits});
  }

  function escape(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  }

  // ---- reveal.js ----

  async function fill(el, base, deck) {
    const line = el.getAttribute('data-datacircle');
    el.removeAttribute('data-datacircle');
    try {
      el.innerHTML = await table(base, parseLine(line));
    } catch (e) {
      // A mistake of the slide shows in it; a failed call leaves the link to datacircle.dev.
      if (e instanceof Mistake) {
        console.error('Datacircle: ' + e.message);
        el.innerHTML = '<p class="datacircle-error">Datacircle: ' + escape(e.message) +
          (/[.!?]$/.test(e.message) ? '' : '.') + ' See the scores and prices on ' + link(HOME, 'Datacircle') + '.</p>';
      } else {
        console.warn('Datacircle: ' + e.message);
      }
    }
    // A slide centered before its table came in is centered again.
    if (deck.isReady()) deck.layout();
  }

  function addStyle() {
    if (document.getElementById('datacircle-style')) return;
    const style = document.createElement('style');
    style.id = 'datacircle-style';
    style.textContent = STYLE;
    // First in the head, so that the deck's own CSS wins over it.
    document.head.insertBefore(style, document.head.firstChild);
  }

  function RevealDatacircle() {
    return {
      id: 'datacircle',
      init(deck) {
        const base = String((deck.getConfig().datacircle || {}).api || API).replace(/\/+$/, '');
        const fillAll = () => Promise.all(placeholders(deck.getRevealElement()).map((el) => fill(el, base, deck)));
        addStyle();
        const filled = fillAll();
        // Slides a plugin listed after this one renders (Markdown) are read once the deck is ready.
        if (!deck.isReady()) deck.on('ready', fillAll);
        // The print view lays out its pages once: it waits for the tables, never longer than PRINT_WAIT.
        const print = deck.getConfig().view === 'print' || /print-pdf/i.test(window.location.search);
        if (print) return Promise.race([filled, sleep(PRINT_WAIT)]).then(() => {});
      },
    };
  }

  return RevealDatacircle;
});
