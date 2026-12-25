// Espace de modération : signalements, dernières modifications, modérateurs
(async () => {
    const $ = id => document.getElementById(id);
    const me = (await db.auth.getSession()).data.session?.user.id;
    db.auth.onAuthStateChange((event, s) => { if (event !== "INITIAL_SESSION" && s?.user.id !== me) setTimeout(() => location.reload(), 0); });
    const role = await myRole();
    if (!role) return $("modDenied").hidden = false;
    $("modBody").hidden = false;

    const KINDS = { band: "Fiche", review: "Avis sur un groupe", album: "Album", album_review: "Avis sur un album" };
    const TABLES = { review: "band_reviews", album: "albums", album_review: "album_reviews" };
    const when = d => new Date(d).toLocaleDateString("fr-FR");
    const el = (tag, props = {}, ...children) => {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children);
        return node;
    };
    const button = (textContent, onclick) => el("button", { type: "button", className: "theme-btn", textContent, onclick });
    const bandLink = (b, page = "groupe") => b ? el("a", { href: `${page}.html?id=${encodeURIComponent(b.id)}`, textContent: b.name }) : "Groupe supprimé";
    const names = async ids => new Map(ids.length ? ((await db.from("profiles").select("id,username").in("id", [...new Set(ids)])).data || []).map(p => [p.id, p.username]) : []);
    const empty = (list, text) => list.replaceChildren(el("li", { className: "muted", textContent: text }));
    const failed = error => { if (error) alert(error.message); return !!error; };

    async function reports() {
        const { data, error } = await db.from("reports").select("*,bands(id,name)").eq("status", "open").order("id").limit(100);
        if (error) return empty($("reports"), "Signalements indisponibles.");
        if (!data.length) return empty($("reports"), "Aucun signalement en attente.");
        // le contenu signalé, pour juger sur pièce
        const content = new Map();
        for (const kind in TABLES) {
            const ids = data.filter(r => r.kind === kind).map(r => r.target_id);
            if (!ids.length) continue;
            const found = await db.from(TABLES[kind]).select("*").in("id", ids);
            (found.data || []).forEach(x => content.set(x.id, x));
        }
        const who = await names([...data.map(r => r.reporter), ...[...content.values()].map(c => c.user_id).filter(Boolean)]);
        const close = async (r, status) => {
            if (failed((await db.from("reports").update({ status, handled_by: me }).eq("id", r.id)).error)) return;
            reports();
        };
        $("reports").replaceChildren(...data.map(r => {
            const target = content.get(r.target_id);
            const item = el("li", {}, el("div", {}, el("strong", {}, `${KINDS[r.kind]} · `, bandLink(r.bands)), el("small", { className: "muted", textContent: when(r.created_at) })),
                el("p", { textContent: `Motif (${who.get(r.reporter) || "Membre"}) : ${r.reason}` }));
            if (r.kind !== "band") item.append(el("blockquote", { textContent: !target ? "Contenu déjà supprimé."
                : r.kind === "album" ? `${target.title} (${target.year ?? "?"})` : `${who.get(target.user_id) || "Membre"}, ${target.rating}/5 : ${target.comment || "(sans commentaire)"}` }));
            const row = el("div", { className: "row" });
            if (r.kind === "band") {
                row.append(el("a", { className: "theme-btn", href: `historique.html?id=${encodeURIComponent(r.band_id)}`, textContent: "Historique" }));
                if (role === "admin") row.append(button("Supprimer la fiche", async () => {
                    if (prompt(`Suppression de « ${r.bands?.name} » avec ses avis et albums. Écrivez SUPPRIMER pour confirmer.`) !== "SUPPRIMER") return;
                    if (!failed((await db.rpc("delete_band", { target: r.band_id })).error)) reports();
                }));
            } else if (target) row.append(button("Supprimer le contenu", async () => {
                if (!confirm("Supprimer ce contenu ?")) return;
                if (failed((await db.from(TABLES[r.kind]).delete().eq("id", r.target_id)).error)) return;
                close(r, "done");
            }));
            row.append(button("Traité", () => close(r, "done")), button("Rejeter", () => close(r, "rejected")));
            item.append(row);
            return item;
        }));
    }

    async function recent() {
        const { data } = await db.from("activity").select("user_id,action,at,bands(id,name)").order("at", { ascending: false }).limit(30);
        if (!data?.length) return empty($("recent"), "Aucune modification.");
        const who = await names(data.map(a => a.user_id));
        $("recent").replaceChildren(...data.map(a => el("li", {}, el("div", {},
            el("span", {}, el("a", { href: `profil.html?id=${encodeURIComponent(a.user_id)}`, textContent: who.get(a.user_id) || "Membre" }), ` · ${a.action} : `, bandLink(a.bands, "historique")),
            el("small", { className: "muted", textContent: when(a.at) })))));
    }

    async function team() {
        const { data } = await db.from("staff").select("*");
        const who = await names((data || []).map(s => s.user_id));
        $("team").replaceChildren(...(data || []).map(s => {
            const item = el("li", {}, el("div", {}, el("a", { href: `profil.html?id=${encodeURIComponent(s.user_id)}`, textContent: who.get(s.user_id) || "Membre" }),
                el("span", { className: "muted", textContent: s.role === "admin" ? "Administrateur" : "Modérateur" })));
            if (role === "admin" && s.role === "modo") item.append(button("Retirer", async () => {
                if (!failed((await db.rpc("set_moderator", { target: s.user_id, enabled: false })).error)) team();
            }));
            return item;
        }));
    }

    if (role === "admin") {
        $("addModo").hidden = false;
        $("addModo").onsubmit = async e => {
            e.preventDefault();
            // % et _ sont des jokers de recherche : on les neutralise pour chercher le pseudo exact
            const pseudo = e.target.elements.pseudo.value.trim().replace(/[\\%_]/g, "\\$&");
            const { data } = await db.from("profiles").select("id,username").ilike("username", pseudo).maybeSingle();
            if (!data) return $("modoMsg").textContent = "Aucun membre avec ce pseudo.";
            if (failed((await db.rpc("set_moderator", { target: data.id, enabled: true })).error)) return;
            $("modoMsg").textContent = `${data.username} est maintenant modérateur.`;
            e.target.reset();
            team();
        };
    }
    reports();
    recent();
    team();
})();
