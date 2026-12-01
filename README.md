# Datacircle for reveal.js

Find the best GTM APIs. We benchmark all the GTM APIs and we put the results on our website. See the results on [datacircle.dev](https://datacircle.dev).

This reveal.js plugin puts our results in your slides as tables. The plugin loads the results from our open API at https://api.datacircle.dev/v1 when the deck opens. You need no key and no account.

| Line | Table | Call |
| --- | --- | --- |
| `best email-finder` | The best plans for one API | `GET /apis/{slug}/best` |
| `plans email-finder sort=price` | Plans matching your search | `GET /plans` |
| `provider bright-data` | One provider's best plan on each API | `GET /providers/{slug}?plans=best` |
| `apis` | Every API with the top plan for each | `GET /apis` |

## Install

With script tags, add the plugin after reveal.js. List it after the Markdown plugin:

```html
<script src="https://cdn.jsdelivr.net/npm/reveal.js@6/dist/reveal.js"></script>
<script src="https://cdn.jsdelivr.net/npm/reveal.js@6/dist/plugin/markdown.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@datacircle/reveal-plugin@0"></script>
<script>
  Reveal.initialize({
    plugins: [RevealMarkdown, RevealDatacircle],
  });
</script>
```

The plugin works with reveal.js 4, 5 and 6. On reveal.js 4 and 5, the Markdown plugin is `plugin/markdown/markdown.js`.

With npm:

```bash
npm install @datacircle/reveal-plugin
```

```js
import Reveal from 'reveal.js';
import Markdown from 'reveal.js/plugin/markdown';
import RevealDatacircle from '@datacircle/reveal-plugin';

Reveal.initialize({
  plugins: [Markdown, RevealDatacircle],
});
```

## Tables

In an HTML slide, an element with `data-datacircle` holds one table:

```html
<section>
  <h2>Who finds work emails best</h2>
  <div data-datacircle="best email-finder limit=5"></div>
</section>
```

In a Markdown slide, a `datacircle` block holds one table a line:

````markdown
```datacircle
best email-finder limit=5
plans "Employee email" sort=price limit=5
```
````

- **best** shows the best plans for one API, by our score out of 100. Name the API by slug, like `email-finder`, or by name, like `Employee email`. Add `limit=` from 1 to 50. With no limit, you get 10.
- **plans** shows plans matching your search. Name the API first. Leave the API out to search every API. Put a value with spaces in quotes, like `query="bright data"`. The options:
  - `query=` for words in the provider or plan name
  - `sort=` for `score`, `provider` or `price`
  - `limit=` from 1 to 50
  - `offset=` to skip that many plans
- **provider** shows one provider's rank and best plan on each API. Name the provider by slug, like `bright-data`, or by name, like `Bright Data`. Add `limit=` for the number of rows. With no limit, you get 10.
- **apis** shows the APIs on datacircle.dev, with the top plan for each. Add `limit=` for the number of rows. With no limit, you get 10.

Each table has the class `datacircle`. The table's caption links to the source page on datacircle.dev. The data is under CC BY 4.0. Keep the caption link to datacircle.dev.

## In your deck

The tables use half your slide's font size, so 10 rows fit on a slide. To change that, add your own CSS, like `.reveal table.datacircle { font-size: 0.4em; }`.

The deck shows at once. Each table shows a link to datacircle.dev until the API answers.

A fragment works on a block too. Put `<!-- .element: class="fragment" -->` after a `datacircle` block, and its tables come in as one fragment.

For a PDF with `?print-pdf`, the deck waits for the tables before it lays out the pages, for 20 seconds at most.

## Errors

For an unreadable line or a refused API call, the plugin shows the reason in place of the table. One example: `sort must be one of: score, provider, price`.

With no answer from the API, the plugin leaves the link to datacircle.dev in place of the table. The plugin logs the reason to the browser's console.

The API takes 60 calls a minute from one address. After a 429, the plugin waits and calls again.

## Links

- Website: https://datacircle.dev
- API: https://api.datacircle.dev/v1
- Spec: https://api.datacircle.dev/v1/openapi.json

MIT License.
