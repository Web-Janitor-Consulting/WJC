const HOST = "www.webjanitor.consulting";
const BARE = "webjanitor.consulting";
const TOO_FAST = 3000; // milliseconds. Nobody fills in the contact form this quickly.

export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        // One address for the site: https://www.
        if (url.hostname === BARE || (url.hostname === HOST && url.protocol === "http:")) {
            url.protocol = "https:";
            url.hostname = HOST;
            return Response.redirect(url.toString(), 301);
        }

        if (url.pathname === "/api/contact" && request.method === "POST") {
            return handleContact(request, env);
        }

        if (url.pathname === "/contact/") {
            return url.searchParams.has("sent")
                ? contactPage(request, env, { sent: true })
                : stampTime(new HTMLRewriter()).transform(await env.ASSETS.fetch(request));
        }

        return env.ASSETS.fetch(request);
    },
};

async function handleContact(request, env) {
    let data;
    try {
        data = await request.formData();
    } catch {
        return contactPage(request, env, { status: 400 });
    }

    // Honeypot: only a bot fills this in. Let it think it worked.
    if (data.get("bot-field")) {
        return thanks();
    }

    const name = oneLine(data.get("name")).slice(0, 200);
    const email = oneLine(data.get("email"));
    const message = String(data.get("message") || "").trim().slice(0, 20000);

    // Bots send the form about a second after loading it. Say it didn't send, in case it was a person.
    const loaded = Number(data.get("loaded"));
    if (!loaded || Date.now() - loaded < TOO_FAST) {
        console.log("[contact] turned away:", loaded ? `sent after ${Date.now() - loaded}ms` : "no load time");
        return contactPage(request, env, { status: 422, name, email, message });
    }

    if (!name || !message || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
        return contactPage(request, env, { status: 422, name, email, message });
    }

    // Only say it was sent if it was.
    try {
        await env.EMAIL.send({
            from: { email: env.CONTACT_FROM, name: "Web Janitor contact form" },
            to: env.CONTACT_TO,
            replyTo: { email, name },
            subject: `Message from ${name}`,
            text: `${message}\n\n${name}\n${email}`,
        });
    } catch (err) {
        console.error("[contact] not sent:", err.code, err.message);
        return contactPage(request, env, { status: 500, name, email, message });
    }

    return thanks();
}

function oneLine(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
}

// Puts the time the page was loaded in the form, so handleContact can tell how long it took.
function stampTime(rewriter) {
    return rewriter.on("#loaded", { element: (el) => el.setAttribute("value", String(Date.now())) });
}

// A redirect, so reloading the page can't send the message twice.
function thanks() {
    return new Response(null, { status: 303, headers: { Location: "/contact/?sent=1" } });
}

// The contact page with the result showing. If it didn't send, what they typed is still in the form.
// Done here instead of in the browser, so it works without JavaScript.
async function contactPage(request, env, { sent = false, status = 200, name = "", email = "", message = "" }) {
    const page = await env.ASSETS.fetch(new URL("/contact/", request.url));
    const headers = new Headers(page.headers);
    headers.set("Cache-Control", "no-store");
    headers.delete("ETag");

    const rewriter = new HTMLRewriter()
        .on("title", { element: (el) => el.prepend(sent ? "Sent: " : "Not sent: ") })
        .on(sent ? "#contact-thanks" : "#contact-error", {
            element(el) {
                el.removeAttribute("hidden");
                el.setAttribute("tabindex", "-1");
                el.setAttribute("autofocus", "");
            },
        });

    if (sent) {
        // Taken out, not hidden: a bot that finds the form here sends it again.
        rewriter.on(".contact-form", { element: (el) => el.remove() });
    } else {
        stampTime(rewriter)
            .on("#name", { element: (el) => el.setAttribute("value", name) })
            .on("#email", { element: (el) => el.setAttribute("value", email) })
            .on("#message", { element: (el) => el.setInnerContent(message) });
    }

    return rewriter.transform(new Response(page.body, { status, headers }));
}
