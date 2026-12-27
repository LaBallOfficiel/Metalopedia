// Import d'une discographie depuis MusicBrainz (base musicale libre), avec choix des sorties
(() => {
    const API = "https://musicbrainz.org/ws/2/";
    let last = 0;
    const pause = ms => new Promise(r => setTimeout(r, ms));
    // MusicBrainz demande une requête par seconde au maximum
    async function slot() {
        const wait = last + 1100 - Date.now();
        last = Date.now() + Math.max(wait, 0);
        if (wait > 0) await pause(wait);
    }
    // Il répond souvent 503 quand il est saturé : on réessaie avant d'abandonner
    async function ask(path, onRetry) {
        const delays = [2000, 4000, 8000];
        for (let attempt = 0; ; attempt++) {
            await slot();
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 15000);
            let res = null;
            try {
                res = await fetch(API + path + "&fmt=json", { signal: ctrl.signal });
                if (res.ok) return await res.json();
            } catch {
                res = null; // coupure réseau, délai dépassé ou réponse illisible
            } finally {
                clearTimeout(timer);
            }
            const temporary = !res || res.ok || res.status === 429 || res.status >= 500;
            if (!temporary || attempt >= delays.length) throw new Error("MusicBrainz ne répond pas. Réessayez dans un instant.");
            onRetry?.(attempt + 2, delays.length + 1);
            await pause(delays[attempt]);
        }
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
            <div id="mbKinds" style="display:flex;flex-wrap:wrap;gap:8px 16px;margin-bottom:8px"></div>
            <ul class="plain" id="mbList"></ul>
            <div class="row"><button type="button" class="theme-btn" id="mbSave" hidden>Ajouter la sélection</button><button type="button" class="theme-btn" id="mbClose">Fermer</button></div>
        </dialog>`);
        const dialog = document.getElementById("importMbDialog");
        const $ = id => dialog.querySelector("#" + id);
        const status = text => { $("mbStatus").textContent = text; };
        $("mbClose").onclick = () => dialog.close();
        dialog.showModal();

        const guard = fn => async (...args) => { try { await fn(...args); } catch (err) { status(err.message); } };
        const retrying = (n, total) => status(`MusicBrainz est chargé, nouvel essai (${n}/${total})…`);
        // en cas d'échec d'une lecture, propose de relancer la même étape
        const step = fn => async (...args) => {
            $("mbList").replaceChildren();
            try { await fn(...args); } catch (err) {
                status(err.message);
                const item = document.createElement("li");
                item.append(Object.assign(document.createElement("button"), { type: "button", className: "theme-btn", textContent: "Réessayer", onclick: () => step(fn)(...args) }));
                $("mbList").replaceChildren(item);
            }
        };

        // 1. choisir le bon artiste (plusieurs groupes peuvent porter le même nom)
        step(async () => {
            status("Recherche du groupe…");
            const found = (await ask(`artist?limit=8&query=${encodeURIComponent(`artist:"${bandName.replace(/[\\"]/g, "\\$&")}"`)}`, retrying)).artists;
            status(found.length ? "Quel est le bon groupe ?" : "Aucun groupe de ce nom sur MusicBrainz.");
            $("mbList").replaceChildren(...found.map(a => {
                const item = document.createElement("li");
                const button = Object.assign(document.createElement("button"), { type: "button", className: "theme-btn" });
                button.textContent = [a.name, a.area?.name || a.country, a["life-span"]?.begin?.slice(0, 4), a.disambiguation].filter(Boolean).join(" · ");
                button.onclick = () => step(releases)(a.id);
                item.append(button);
                return item;
            }));
        })();

        // 2. cocher les sorties à ajouter
        async function releases(artist) {
            const groups = [];
            for (let offset = 0, total = 1; offset < Math.min(total, 500); offset += 100) {
                status(`Lecture de la discographie… (${groups.length})`);
                const page = await ask(`release-group?artist=${artist}&limit=100&offset=${offset}`, retrying);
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
            status(`${rows.length} sortie(s) trouvée(s). Tout est coché.`);
            $("mbList").replaceChildren(...rows.map((r, i) => {
                const item = document.createElement("li");
                item.innerHTML = `<label class="mb-row"><input type="checkbox" value="${i}" checked>
                    <span><strong>${esc(r.title)}</strong> <small class="muted">${ALBUM_KINDS[r.kind]} · ${r.year ?? "?"}</small></span></label>`;
                return item;
            }));
            // une case par type présent, pour cocher ou décocher tout un groupe de sorties
            const boxes = [...$("mbList").querySelectorAll("input")];
            const toggles = Object.keys(ALBUM_KINDS).map(kind => {
                const mine = boxes.filter(box => rows[box.value].kind === kind);
                if (!mine.length) return null;
                const label = document.createElement("label");
                label.className = "mb-row";
                const all = Object.assign(document.createElement("input"), { type: "checkbox", checked: true });
                all.onchange = () => mine.forEach(box => { box.checked = all.checked; });
                label.append(all, ` ${ALBUM_KINDS[kind]} (${mine.length})`);
                return { label, all, mine };
            }).filter(Boolean);
            $("mbList").onchange = () => toggles.forEach(({ all, mine }) => {
                const count = mine.filter(box => box.checked).length;
                all.checked = count === mine.length;
                all.indeterminate = count > 0 && count < mine.length;
            });
            $("mbKinds").replaceChildren(...toggles.map(t => t.label));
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
