// Réseaux sociaux du profil et comptes liés
const SOCIALS = {
    instagram:  { label: "Instagram",  icon: "fa-brands fa-instagram",  base: "https://instagram.com/" },
    facebook:   { label: "Facebook",   icon: "fa-brands fa-facebook",   base: "https://facebook.com/" },
    tiktok:     { label: "TikTok",     icon: "fa-brands fa-tiktok",     base: "https://tiktok.com/@" },
    youtube:    { label: "YouTube",    icon: "fa-brands fa-youtube",    base: "https://youtube.com/@" },
    twitch:     { label: "Twitch",     icon: "fa-brands fa-twitch",     base: "https://twitch.tv/" },
    x:          { label: "X",          icon: "fa-brands fa-x-twitter",  base: "https://x.com/" },
    bluesky:    { label: "Bluesky",    icon: "fa-brands fa-bluesky",    base: "https://bsky.app/profile/" },
    discord:    { label: "Discord",    icon: "fa-brands fa-discord",    base: "" },
    linkedin:   { label: "LinkedIn",   icon: "fa-brands fa-linkedin",   base: "https://linkedin.com/in/" },
    github:     { label: "GitHub",     icon: "fa-brands fa-github",     base: "https://github.com/" },
    spotify:    { label: "Spotify",    icon: "fa-brands fa-spotify",    base: "https://open.spotify.com/user/" },
    soundcloud: { label: "SoundCloud", icon: "fa-brands fa-soundcloud", base: "https://soundcloud.com/" },
    steam:      { label: "Steam",      icon: "fa-brands fa-steam",      base: "https://steamcommunity.com/id/" },
    website:    { label: "Site web",   icon: "fa-solid fa-globe",       base: "https://" }
};

// accepte un pseudo (@joey) ou une adresse complète
function socialValue(key, text) {
    let v = text.trim();
    if (!v) return "";
    if (/^https?:\/\//i.test(v) || /^(www\.)?[a-z0-9-]+\.[a-z]{2,}\//i.test(v)) {
        v = "https://" + v.replace(/^https?:\/\//i, "");
        return v.split("#")[0].replace(/\?(si|igsh|_t|utm_[^=]*)=.*$/i, "");
    }
    if (key === "discord") return v.replace(/^@/, "").toLowerCase();
    return SOCIALS[key].base + v.replace(/^@/, "");
}

function drawSocials(box, socials = {}) {
    box.replaceChildren(...Object.entries(SOCIALS).filter(([key]) => socials[key]).map(([key, s]) => {
        const value = socials[key];
        const link = value.startsWith("https://");
        const el = document.createElement(link ? "a" : "button");
        if (link) Object.assign(el, { href: value, target: "_blank", rel: "noopener nofollow ugc" });
        else {
            el.type = "button"; // pseudo Discord : un clic le copie
            el.onclick = async () => {
                try { await navigator.clipboard.writeText(value); el.dataset.tip = "Copié !"; }
                catch { el.dataset.tip = value; }
                setTimeout(() => delete el.dataset.tip, 2500);
            };
        }
        el.title = link ? s.label : `Discord : ${value} (cliquer pour copier)`;
        el.setAttribute("aria-label", el.title);
        el.append(Object.assign(document.createElement("i"), { className: s.icon }));
        return el;
    }));
}

// Comptes liés : Google, Discord et e-mail sur un seul compte
async function drawIdentities(box) {
    const here = new URL("profil.html", location.href).href;
    const names = { email: "E-mail et mot de passe", google: "Google", discord: "Discord" };
    const { data, error } = await db.auth.getUserIdentities();
    const { data: { user } } = await db.auth.getUser();
    if (error || !user) { box.textContent = "Comptes liés indisponibles."; return; }

    const say = text => { box.querySelector("[role=status]").textContent = text; };
    const explain = e => /manual linking/i.test(e.message) ? "La liaison manuelle n'est pas encore activée sur le site." : e.message;
    const button = (text, onclick) => Object.assign(document.createElement("button"), { type: "button", className: "theme-btn", textContent: text, onclick });
    const list = data.identities;

    box.innerHTML = `<h3>Comptes liés</h3><p class="muted">Compte : ${esc(user.email)}. Liez vos connexions pour retrouver le même profil.</p>
        <ul class="plain"></ul><div class="row"></div><p class="muted" role="status"></p>`;
    list.forEach(identity => {
        const li = document.createElement("li"), line = document.createElement("div");
        const mail = identity.identity_data?.email;
        line.append(Object.assign(document.createElement("span"), { textContent: (names[identity.provider] || identity.provider) + (mail ? ` (${mail})` : "") }));
        if (list.length > 1) line.append(button("Délier", async () => {
            if (!confirm("Délier cette connexion ?")) return;
            const res = await db.auth.unlinkIdentity(identity);
            if (res.error) return say(explain(res.error));
            drawIdentities(box);
        }));
        li.append(line);
        box.querySelector("ul").append(li);
    });

    const row = box.querySelector(".row");
    for (const provider of ["google", "discord"]) {
        if (list.some(i => i.provider === provider)) continue;
        row.append(button("Lier " + names[provider], async () => {
            const res = await db.auth.linkIdentity({ provider, options: { redirectTo: here } });
            if (res.error) say(explain(res.error));
        }));
    }
    row.append(button(list.some(i => i.provider === "email") ? "Changer le mot de passe" : "Ajouter un mot de passe", async () => {
        const password = prompt("Mot de passe (6 caractères minimum) :");
        if (!password) return;
        const res = await db.auth.updateUser({ password });
        say(res.error ? res.error.message : `Mot de passe enregistré : connexion possible avec ${user.email}.`);
    }));
}
