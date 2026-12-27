// Export public des données musicales en JSON (aucune donnée de compte : ni avis, ni profils, ni auteurs)
(() => {
    const $ = id => document.getElementById(id);
    const parts = origin => String(origin || "").split(",").map(p => p.trim()).filter(Boolean);
    const countryOf = b => parts(b.origin).at(-1) || null;
    const cityOf = b => parts(b.origin).length > 1 ? parts(b.origin)[0] : null;
    const regionOf = b => parts(b.origin).length > 2 ? parts(b.origin).slice(1, -1).join(", ") : null;
    const key = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const publicUrl = path => path ? db.storage.from("band-media").getPublicUrl(path).data.publicUrl : null;

    // clé JSON : [libellé, valeur, coché au départ]
    const BAND = {
        groupe: ["Groupe", b => b.name, true],
        ville: ["Ville", cityOf, true],
        region: ["Région", regionOf, false],
        pays: ["Pays", countryOf, true],
        genres: ["Genres", b => b.genres || [], true],
        annee_formation: ["Année de formation", b => b.year, true],
        annee_fin: ["Année de séparation", b => b.year_end, false],
        membres: ["Membres actuels", b => b.members || [], false],
        anecdote: ["Anecdote", b => b.anecdote || null, false]
    };
    const RELEASES = { album: "Albums", ep: "EP", single: "Singles", live: "Lives", compilation: "Compilations", demo: "Démos" };
    const EXTRAS = {
        historique_membres: ["Historique des membres", "band_member_history", "position", m => ({ nom: m.name, role: m.role, periodes: m.periods })],
        liens: ["Liens d'écoute et références", "band_links", "label", l => ({ type: l.kind, nom: l.label, url: l.url })],
        images: ["Logos et photos (adresses)", "band_media", "created_at", f => ({ type: f.kind, legende: f.caption || null, url: publicUrl(f.path) })]
    };

    function checks(name, entries) {
        document.querySelector(`[data-checks="${name}"]`).replaceChildren(...entries.map(([value, text, checked]) => {
            const label = document.createElement("label");
            label.append(Object.assign(document.createElement("input"), { type: "checkbox", name, value, checked }), text);
            return label;
        }));
    }
    checks("band", Object.entries(BAND).map(([k, [text, , on]]) => [k, text, on]));
    checks("release", Object.entries(RELEASES).map(([k, text]) => [k, text, k === "album"]));
    checks("extra", Object.entries(EXTRAS).map(([k, [text]]) => [k, text, false]));
    const checked = name => [...document.querySelectorAll(`input[name="${name}"]:checked`)].map(i => i.value);

    // Supabase limite le nombre de lignes par requête : on lit page par page
    async function readAll(table, columns, order) {
        const rows = [];
        for (;;) {
            const { data, error } = await db.from(table).select(columns).order(order).order("id").range(rows.length, rows.length + 999);
            if (error) throw new Error(error.message);
            if (!data.length) return rows;
            rows.push(...data);
        }
    }
    const byBand = rows => rows.reduce((map, r) => map.set(r.band_id, [...(map.get(r.band_id) || []), r]), new Map());

    let bands = null;
    const loadBands = async () => bands ||= await readAll("bands", "id,name,origin,year,year_end,genres,members,anecdote", "name");

    loadBands().then(all => {
        const fill = (select, values) => select.append(...[...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(v => new Option(v, v)));
        fill($("cCountry"), all.map(countryOf));
        fill($("cGenre"), all.flatMap(b => b.genres || []));
    }).catch(() => { $("exportMsg").textContent = "Impossible de charger les groupes. Rechargez la page."; });

    function matches(b) {
        const name = key($("cName").value), city = key($("cCity").value);
        const min = Number($("cYearMin").value), max = Number($("cYearMax").value), status = $("cStatus").value;
        return (!name || key(b.name).includes(name))
            && (!city || key(parts(b.origin).slice(0, -1).join(", ")).includes(city))
            && (!$("cCountry").value || countryOf(b) === $("cCountry").value)
            && (!$("cGenre").value || (b.genres || []).includes($("cGenre").value))
            && (!status || (status === "actif") === (b.year_end === null))
            && (!min || (b.year !== null && b.year >= min))
            && (!max || (b.year !== null && b.year <= max));
    }

    // un groupe n'est jamais coupé entre deux parties
    function split(list, limit) {
        const out = [[]];
        let size = 0;
        for (const item of list) {
            const bytes = new Blob([JSON.stringify(item, null, 2)]).size;
            if (limit && size + bytes > limit && out.at(-1).length) { out.push([]); size = 0; }
            out.at(-1).push(item);
            size += bytes;
        }
        return out;
    }

    let urls = [];
    function show(list) {
        urls.forEach(URL.revokeObjectURL);
        urls = [];
        const chunks = split(list, Number($("split").value) * 1024 * 1024);
        const date = new Date().toISOString().slice(0, 10);
        $("files").replaceChildren(...chunks.map((groupes, i) => {
            const content = { source: "Melalopedia", date, partie: i + 1, parties: chunks.length, total_groupes: list.length, groupes };
            const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
            urls.push(url);
            const suffix = chunks.length > 1 ? `-partie-${i + 1}-sur-${chunks.length}` : "";
            return Object.assign(document.createElement("a"), { className: "theme-btn", href: url, download: `melalopedia-${date}${suffix}.json`,
                textContent: chunks.length > 1 ? `Télécharger la partie ${i + 1}/${chunks.length}` : "Télécharger le JSON" });
        }));
        $("exportMsg").textContent = `${list.length} groupe(s), ${chunks.length} fichier(s).`;
    }

    // un changement de choix rend les anciens fichiers obsolètes
    $("exportForm").addEventListener("input", () => { $("files").replaceChildren(); $("exportMsg").textContent = ""; });

    $("exportForm").onsubmit = async e => {
        e.preventDefault();
        const fields = checked("band"), kinds = checked("release"), extras = checked("extra");
        $("files").replaceChildren();
        if (!fields.length && !kinds.length && !extras.length) return $("exportMsg").textContent = "Cochez au moins une information.";
        $("run").disabled = true;
        $("exportMsg").textContent = "Préparation…";
        try {
            const all = await loadBands();
            const releases = kinds.length ? byBand(await readAll("albums", "id,band_id,title,kind,year", "year")) : new Map();
            const tables = {};
            for (const x of extras) {
                const [, table, order] = EXTRAS[x];
                tables[x] = byBand(await readAll(table, "*", order));
            }
            const min = Number($("cRelMin").value), max = Number($("cRelMax").value);
            const list = [];
            for (const b of all.filter(matches)) {
                const mine = (releases.get(b.id) || []).filter(r => kinds.includes(r.kind)
                    && (!min || (r.year !== null && r.year >= min)) && (!max || (r.year !== null && r.year <= max)));
                if (kinds.length && $("cOnlyWith").checked && !mine.length) continue;
                const item = {};
                fields.forEach(f => { item[f] = BAND[f][1](b); });
                // le nom reste nécessaire pour savoir à qui appartiennent les sorties et compléments
                if (!fields.includes("groupe") && (kinds.length || extras.length)) item.groupe = b.name;
                kinds.forEach(k => { item[k] = mine.filter(r => r.kind === k).map(r => ({ titre: r.title, annee: r.year })); });
                extras.forEach(x => { item[x] = (tables[x].get(b.id) || []).map(EXTRAS[x][3]); });
                list.push(item);
            }
            if (!list.length) $("exportMsg").textContent = "Aucun groupe ne correspond à ces conditions.";
            else show(list);
        } catch (err) {
            $("exportMsg").textContent = "Export impossible : " + err.message;
        } finally {
            $("run").disabled = false;
        }
    };
})();
