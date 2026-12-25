// Historique d'une fiche : ce qui a changé, et retour en arrière pour la modération
(async () => {
    const $ = id => document.getElementById(id);
    const bandId = new URLSearchParams(location.search).get("id");
    const LABELS = { name: "Nom", origin: "Origine", year: "Année de formation", year_end: "Année de séparation", genres: "Genres", members: "Membres", anecdote: "Anecdote" };
    const TABLES = { band_links: "Lien", band_member_history: "Membre", albums: "Album" };
    const when = d => new Date(d).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
    const show = v => esc([].concat(v ?? "").join(", ") || "(vide)");
    const user = (await db.auth.getSession()).data.session?.user.id;
    db.auth.onAuthStateChange((event, s) => { if (event !== "INITIAL_SESSION" && s?.user.id !== user) setTimeout(() => location.reload(), 0); });

    const { data: band } = await db.from("bands").select("*").eq("id", bandId).maybeSingle();
    if (!band) return $("hName").textContent = "Groupe introuvable";
    $("hName").textContent = "Historique de " + band.name;
    $("hBack").href = `groupe.html?id=${encodeURIComponent(bandId)}`;
    if (!user) return $("revisions").innerHTML = "<li class='muted'>Connectez-vous pour voir l'historique.</li>";

    const role = await myRole();
    const [revs, backups] = await Promise.all([
        db.from("band_revisions").select("*").eq("band_id", bandId).order("id", { ascending: false }).limit(100),
        role ? db.from("item_backups").select("*").eq("old_data->>band_id", bandId).order("id", { ascending: false }).limit(100) : { data: [] }
    ]);
    const people = [...new Set([...(revs.data || []), ...(backups.data || [])].map(r => r.changed_by).filter(Boolean))];
    const names = new Map(people.length ? ((await db.from("profiles").select("id,username").in("id", people)).data || []).map(p => [p.id, p.username]) : []);
    const author = id => id ? `<a href="profil.html?id=${encodeURIComponent(id)}">${esc(names.get(id) || "Membre")}</a>` : "Inconnu";

    const restore = async (fn, args) => {
        if (!confirm("Revenir à cette version ?")) return;
        const { data, error } = await db.rpc(fn, args);
        alert(error ? error.message : data);
        if (!error) location.reload();
    };
    const button = (label, action) => Object.assign(document.createElement("button"), { type: "button", className: "theme-btn", textContent: label, onclick: action });

    // chaque version enregistrée est celle d'AVANT la modification ; "après" est la suivante
    let after = band, shown = 0;
    for (const r of revs.data || []) {
        const changes = Object.keys(LABELS).filter(k => JSON.stringify(r.old_data[k]) !== JSON.stringify(after[k]));
        const lines = changes.map(k => `<p><strong>${LABELS[k]} :</strong> <del>${show(r.old_data[k])}</del> → <ins>${show(after[k])}</ins></p>`);
        after = r.old_data;
        if (!changes.length) continue;
        const item = document.createElement("li");
        item.innerHTML = `<div><span>${author(r.changed_by)}</span><small class="muted">${when(r.changed_at)}</small></div>${lines.join("")}`;
        if (role) item.append(button("Revenir à la version d'avant", () => restore("restore_revision", { revision: r.id })));
        $("revisions").append(item);
        shown++;
    }
    if (!shown) $("revisions").innerHTML = "<li class='muted'>Aucune modification de la fiche.</li>";

    if (!role) return;
    $("backupPanel").hidden = false;
    for (const b of backups.data || []) {
        const d = b.old_data;
        const item = document.createElement("li");
        item.innerHTML = `<div><span>${TABLES[b.table_name] || "Élément"} ${b.action === "DELETE" ? "supprimé" : "modifié"} : <strong>${esc(d.title || d.name || d.label)}</strong> ${esc(d.url || d.periods || d.year || "")}</span><small class="muted">${when(b.changed_at)}</small></div><p class="muted">Par ${author(b.changed_by)}</p>`;
        item.append(button("Restaurer", () => restore("restore_item", { backup_id: b.id })));
        $("backups").append(item);
    }
    if (!backups.data?.length) $("backups").innerHTML = "<li class='muted'>Rien à restaurer.</li>";
})();
