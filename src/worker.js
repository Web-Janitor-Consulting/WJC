const HOST = "www.webjanitor.consulting";
const BARE = "webjanitor.consulting";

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

        return env.ASSETS.fetch(request);
    },
};

async function handleContact(request, env) {
    let data;
    try {
        data = await request.formData();
    } catch {
        return backToForm("error");
    }

    // Honeypot: only a bot fills this in. Let it think it worked.
    if (data.get("bot-field")) {
        return backToForm("sent");
    }

    const name = oneLine(data.get("name")).slice(0, 200);
    const email = oneLine(data.get("email"));
    const message = String(data.get("message") || "").trim().slice(0, 20000);

    if (!name || !message || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
        return backToForm("error");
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
        return backToForm("error");
    }

    return backToForm("sent");
}

function oneLine(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
}

// contact.html shows a message for ?sent=1 and for ?error=1
function backToForm(result) {
    return new Response(null, { status: 303, headers: { Location: `/contact/?${result}=1` } });
}
