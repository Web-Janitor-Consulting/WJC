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
npm run build
npm run deploy     # wrangler deploy
```

`npm run deploy` publishes to https://www.webjanitor.consulting. The `routes` in
`wrangler.jsonc` are what put the Worker on the domain. To try a build first,
`npx wrangler versions upload` gives it a preview URL and leaves the live site
alone.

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

### Cloudflare Workers Builds (recommended CI)

Connect the repo in the Cloudflare dashboard under **Workers & Pages → Create →
Connect to Git**. Set:

| Setting                | Value           |
| ---------------------- | --------------- |
| Build command          | `npm run build` |
| Build output directory | `_site`         |
| Node version           | `26`            |

No GitHub Actions minutes consumed — builds run on Cloudflare's infra.
