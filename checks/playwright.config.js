import { siteConfig } from "site-checks/config";

export default siteConfig({
  // The real Worker with the real config. Locally, email is only pretend.
  command: "npx wrangler dev --assets .check/site --port 8790 --inspector-port 9330",
});
