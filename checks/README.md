# Checks

Accessibility and speed checks for every page, in Chrome, Safari and Firefox's engines.
`npm run deploy` runs them first and stops if anything fails.

```sh
npx playwright install chromium webkit firefox   # once per computer

npm run check        # build a separate copy and check it. Safe while the dev server is running
npm run check:live   # check www.webjanitor.consulting. No speed checks, and it never sends an email
```

The checks every page has to pass come from
[site-checks](https://github.com/Web-Janitor-Consulting/site-checks), at the version in
`package.json`. Its README says what they are, how to run one at a time, and how to change them.

To move to a new version, npm needs a flag:

```sh
npm i -D --allow-git=all github:Web-Janitor-Consulting/site-checks#v1.0.1
```

`site.spec.js` has what only this site needs:

- the list of pages
- the speed limits, set just above what the pages score now
- the contact form sending, failing and turning away bots, with and without JavaScript
- the shutoff valve

Before a big change, also go through the contact form with VoiceOver on a real phone. Nothing
here can tell you whether a screen reader makes sense of it.
