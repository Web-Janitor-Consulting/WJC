# Checks

Accessibility and speed checks for every page, in Chrome, Safari and Firefox's engines.
`npm run deploy` runs them first and stops if anything fails.

```sh
npx playwright install chromium webkit firefox   # once per computer

npm run check        # build a separate copy and check it. Safe while the dev server is running
npm run check:live   # check www.webjanitor.consulting. No speed checks, and it never sends an email
```

One check at a time, against the last build:

```sh
npx playwright test -c checks -g "valve" --project=safari
npx playwright show-report .check/report         # what failed, with the Lighthouse reports
```

## What it checks

| Check | Where | Has to be |
| --- | --- | --- |
| axe's full default rules, plus link and button size | all four | no violations |
| Contrast of text over drawings, measured from a picture of the page | Chrome | WCAG AA |
| Autofill hints on name, email and phone fields | all four | present |
| No script errors | all four | none |
| Sideways scrolling on a 320px screen | Chrome | none |
| Tab through the page: visible, not covered, looks focused, not stuck | Chrome | every stop |
| Jump when the web fonts replace the fallback | Chrome | 0.01 or less |
| Lighthouse as a slow phone, middle of three runs | Chrome | limits in `site.spec.js` |

"All four" is desktop Chrome, a phone in Chrome, Safari's engine as an iPhone, and Firefox.

`site.spec.js` adds what only this site has: the contact form sending and failing, with and
without JavaScript, and the shutoff valve. axe only sees what's showing, so run
`accessible(page)` again after anything on a page changes.

The speed limits sit just above today's numbers. If one trips, the page got heavier. Fix the
page before raising the limit.

Things axe isn't sure about are listed in the report as "look at this". They don't fail.

## What it can't tell you

- **Whether a screen reader makes sense of it.** Before a big change, go through the contact
  form with VoiceOver on a real phone.
- **Whether real visitors get a fast page.** That's Cloudflare Web Analytics.
- **Whether the words are any good.**

## Using it on another site

| File | |
| --- | --- |
| `baseline.js` | The same everywhere. Copy it, don't edit it. |
| `playwright.config.js` | Copy it, then change the server command and the port. |
| `site.spec.js` | Write a new one: the pages, the speed limits, and whatever on the site moves. |

1. `npm i -D @playwright/test @axe-core/playwright lighthouse`
2. Copy the first two files. For Cloudflare Pages the server command is
   `npx wrangler pages dev <build folder> --port 8790`.
3. Start `site.spec.js` with this, and add from there:

   ```js
   import { everyPage, speed } from "./baseline.js";

   const pages = ["/", "/about/"]; // one of each kind of page is enough
   everyPage(pages);
   speed(pages, { score: 90, lcp: 3000, tbt: 300, cls: 0.1 });
   ```

4. Run it, fix what it finds, then lower the speed limits to just above what you got.

On GitHub Actions, add `npx playwright install --with-deps chromium webkit firefox` before the
checks. For a push that only changes posts, `--project=desktop --project=phone` skips the slow
half. The font check depends on the fonts installed on the machine, so a Linux runner needs
fallback fonts that name its own (Liberation Sans, not Arial).

## Why it's a copy and not a package

Playwright, axe and Lighthouse do the hard part, and they're already packages. What's left to
share is one file. A package would add releases, versions and a repo to look after, to save
copying that file to a second site.

The copy in this repo is the original. Change it here, raise the version in its first comment,
and copy it over. To see whether another site is behind, `diff` the two.

Move it to its own repo when either of these happens:

- a third site uses it
- the same fix has to be copied over twice in a few months

Even then, a git repo with tags is enough (`npm i -D github:<owner>/<repo>#v2`). It doesn't need
to be on npm.
