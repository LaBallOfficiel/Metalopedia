// Import d'une discographie depuis MusicBrainz (base musicale libre), avec choix des sorties
(() => {
    const API = "https://musicbrainz.org/ws/2/";
    let last = 0;
    // MusicBrainz demande une requête par seconde au maximum
    async function ask(path) {
        const wait = last + 1100 - Date.now();
        last = Date.now() + Math.max(wait, 0);
        if (wait > 0) await new Promise(r => setTimeout(r, wait));
        const res = await fetch(API + path + "&fmt=json").catch(() => null);
        if (!res?.ok) throw new Error("MusicBrainz ne répond pas. Réessayez dans un instant.");
        return res.json();
    }
    function kindOf(group) {
        const extra = group["secondary-types"] || [];
        if (extra.includes("Demo")) return "demo";
        if (extra.includes("Live")) return "live";
        if (extra.includes("Compilation")) return "compilation";
        if (extra.length) return null; // remix, interview, bande originale…
        return { Album: "album", EP: "ep", Single: "single" }[group["primary-type"]] || null;
    }
    const same = (title, kind) => title.trim().toLowerCase() + "|" + kind;

    window.openImport = (bandId, bandName, done) => {
        document.getElementById("importMbDialog")?.remove();
        document.body.insertAdjacentHTML("beforeend", `<dialog id="importMbDialog">
            <h2>Importer la discographie</h2>
            <p class="muted">Source : <a href="https://musicbrainz.org" target="_blank" rel="noopener">MusicBrainz</a></p>
            <p id="mbStatus" role="status"></p>
            <ul class="plain" id="mbList"></ul>
            <div class="row"><button type="button" class="theme-btn" id="mbSave" hidden>Ajouter la sélection</button><button type="button" class="theme-btn" id="mbClose">Fermer</button></div>
        </dialog>`);
        const dialog = document.getElementById("importMbDialog");
        const $ = id => dialog.querySelector("#" + id);
        const status = text => { $("mbStatus").textContent = text; };
        $("mbClose").onclick = () => dialog.close();
        dialog.showModal();

        const guard = fn => async (...args) => { try { await fn(...args); } catch (err) { status(err.message); } };

        // 1. choisir le bon artiste (plusieurs groupes peuvent porter le même nom)
        guard(async () => {
            status("Recherche du groupe…");
            const found = (await ask(`artist?limit=8&query=${encodeURIComponent(`artist:"${bandName.replace(/[\\"]/g, "\\$&")}"`)}`)).artists;
            status(found.length ? "Quel est le bon groupe ?" : "Aucun groupe de ce nom sur MusicBrainz.");
            $("mbList").replaceChildren(...found.map(a => {
                const item = document.createElement("li");
                const button = Object.assign(document.createElement("button"), { type: "button", className: "theme-btn" });
                button.textContent = [a.name, a.area?.name || a.country, a["life-span"]?.begin?.slice(0, 4), a.disambiguation].filter(Boolean).join(" · ");
                button.onclick = guard(() => releases(a.id));
                item.append(button);
                return item;
            }));
        })();

        // 2. cocher les sorties à ajouter
        async function releases(artist) {
            $("mbList").replaceChildren();
            const groups = [];
            for (let offset = 0, total = 1; offset < Math.min(total, 500); offset += 100) {
                status(`Lecture de la discographie… (${groups.length})`);
                const page = await ask(`release-group?artist=${artist}&limit=100&offset=${offset}`);
                total = page["release-group-count"];
                groups.push(...page["release-groups"]);
            }
            const { data, error } = await db.from("albums").select("title,kind").eq("band_id", bandId);
            if (error) throw new Error("La discographie est indisponible.");
            const known = new Set(data.map(a => same(a.title, a.kind)));
            const rows = [];
            for (const g of groups.sort((a, b) => (a["first-release-date"] || "9").localeCompare(b["first-release-date"] || "9"))) {
                const kind = kindOf(g), title = g.title.trim().slice(0, 150);
                if (!kind || !title || known.has(same(title, kind))) continue;
                known.add(same(title, kind));
                const year = Number((g["first-release-date"] || "").slice(0, 4));
                rows.push({ band_id: bandId, title, kind, year: year >= 1900 && year <= 2100 ? year : null, mbid: g.id });
            }
            if (!rows.length) return status("Rien de nouveau à ajouter.");
            status(`${rows.length} sortie(s) trouvée(s). Les albums et EP sont cochés.`);
            $("mbList").replaceChildren(...rows.map((r, i) => {
                const item = document.createElement("li");
                item.innerHTML = `<label class="mb-row"><input type="checkbox" value="${i}" ${r.kind === "album" || r.kind === "ep" ? "checked" : ""}>
                    <span><strong>${esc(r.title)}</strong> <small class="muted">${ALBUM_KINDS[r.kind]} · ${r.year ?? "?"}</small></span></label>`;
                return item;
            }));
            $("mbSave").hidden = false;
            $("mbSave").onclick = guard(async () => {
                const chosen = [...$("mbList").querySelectorAll("input:checked")].map(c => rows[c.value]);
                if (!chosen.length) return status("Cochez au moins une sortie.");
                $("mbSave").disabled = true;
                let { error: failed } = await db.from("albums").insert(chosen);
                if (failed?.code === "23505") { // quelqu'un en a ajouté entre-temps : une par une
                    failed = null;
                    for (const row of chosen) {
                        const res = await db.from("albums").insert(row);
                        if (res.error && res.error.code !== "23505") failed = res.error;
                    }
                }
                $("mbSave").disabled = false;
                if (failed) throw new Error(failed.message);
                window.dispatchEvent(new Event("albums-changed"));
                dialog.close();
                done();
            });
        }
    };
})();
