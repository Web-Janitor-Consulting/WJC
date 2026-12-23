# Web Janitor Consulting

Custom Eleventy site, deployed on Cloudflare Workers (Static Assets).

## Local dev

```sh
nvm use
npm install
npm run dev        # Wrangler serves http://localhost:8787 with live reload
                   # Eleventy + PostCSS rebuild _site/ on file changes
```

In local dev the contact form doesn't send anything. Wrangler prints the email
it would have sent, and the page behaves as it does live.

## Production build

```sh
npm run build      # Outputs to _site/
```

## Deploy

```sh
nvm use
npm install
npm run deploy
```

`npm run deploy` builds a fresh copy, runs the [checks](checks/README.md) on it, and publishes
that copy to https://www.webjanitor.consulting if everything passes. The dev server can stay
running. The `routes` in `wrangler.jsonc` are what put the Worker on the domain.

To try a build first, `npm run check:build && npx wrangler versions upload --assets .check/site`
gives it a preview URL and leaves the live site alone.

### Contact form

`src/worker.js` sends the form with Cloudflare Email Service, through the
`send_email` binding. There is no API key. The domain has to be turned on once:

```sh
cf email-sending subdomains create -z webjanitor.consulting --name webjanitor.consulting
```

That adds its records under `cf-bounce.webjanitor.consulting`. The domain's own
mail stays with Fastmail.

If a message doesn't send, the Worker returns the contact page with the error
showing and everything they typed still in the form. It works without JavaScript.

Two things keep spam out. A hidden field catches bots that fill in everything. The
Worker also puts the time the page was loaded in the form, and turns away anything
sent within three seconds. Only the second kind shows in the logs, as `[contact] turned away`.

### Cloudflare Workers Builds (recommended CI)

Connect the repo in the Cloudflare dashboard under **Workers & Pages → Create →
Connect to Git**. Set:

| Setting                | Value           |
| ---------------------- | --------------- |
| Build command          | `npm run build` |
| Build output directory | `_site`         |
| Node version           | `26`            |

No GitHub Actions minutes consumed — builds run on Cloudflare's infra.
