// Page modération : vérification de l'installation et export de la base (admin)
(async () => {
    const $ = id => document.getElementById(id);
    const role = await myRole();
    if (!role) return;

    // ---------- Vérification ----------
    const CHECKS = [
        ["Groupes (01)", () => db.from("bands").select("id").limit(1)],
        ["Avis et anti-doublons (04)", () => db.from("band_reviews").select("id").limit(1)],
        ["Profils et favoris (05)", () => db.from("user_favorites").select("user_id").limit(1)],
        ["Réseaux sociaux (06)", () => db.from("profiles").select("socials").limit(1)],
        ["Calendrier de l'Avent (06)", () => db.rpc("get_advent")],
        ["Abonnements (07)", () => db.from("follows").select("follower").limit(1)],
        ["Albums (08)", () => db.from("albums").select("id").limit(1)],
        ["Signalements (08)", () => db.from("reports").select("id").limit(1)],
        ["Liste « À écouter » (08)", () => db.from("listen_list").select("id").limit(1)],
        ["Import MusicBrainz (09)", () => db.from("albums").select("mbid").limit(1)]
    ];
    $("checkBtn").onclick = async () => {
        $("checks").replaceChildren();
        for (const [label, run] of CHECKS) {
            const { error } = await run();
            $("checks").append(Object.assign(document.createElement("li"), { textContent: `${error ? "✗" : "✓"} ${label}${error ? " : " + error.message : ""}` }));
        }
    };

    // ---------- Export ----------
    if (role !== "admin") return;
    $("backupSection").hidden = false;
    // table : colonnes qui donnent un ordre stable pour lire page par page
    const TABLES = { bands: ["id"], band_links: ["id"], band_member_history: ["id"], band_media: ["id"], albums: ["id"], album_reviews: ["id"],
        band_reviews: ["id"], profiles: ["id"], staff: ["user_id"], follows: ["follower", "followed"], band_revisions: ["id"], item_backups: ["id"], reports: ["id"], activity: ["id"] };
    const status = text => { $("backupMsg").textContent = text; };

    async function read(table, order) {
        const rows = [];
        for (;;) {
            let query = db.from(table).select("*");
            order.forEach(column => { query = query.order(column); });
            const { data, error } = await query.range(rows.length, rows.length + 999);
            if (error) throw new Error(`${table} : ${error.message}`);
            if (!data.length) return rows; // la base peut limiter la taille d'une page
            rows.push(...data);
        }
    }
    function download(name, content) {
        const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
        const link = Object.assign(document.createElement("a"), { href: url, download: `${name}-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    const run = fn => async e => {
        e.target.disabled = true;
        try { await fn(); } catch (err) { status("Export interrompu : " + err.message); }
        e.target.disabled = false;
    };
    $("exportAll").onclick = run(async () => {
        const backup = {};
        for (const [table, order] of Object.entries(TABLES)) {
            status(`Lecture de ${table}…`);
            backup[table] = await read(table, order);
        }
        download("melalopedia-sauvegarde", backup);
        status(`Sauvegarde téléchargée (${backup.bands.length} groupes).`);
    });
    $("exportBands").onclick = run(async () => {
        const bands = await read("bands", ["id"]);
        download("melalopedia-groupes", bands.map(b => ({ name: b.name, origin: b.origin, year: b.year, yearEnd: b.year_end, genre: b.genres, anecdote: b.anecdote, membres: b.members })));
        status(`${bands.length} groupes exportés, réimportables avec « Importer ».`);
    });
})();
