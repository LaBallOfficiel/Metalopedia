async function loadBands() {
    const all = [];
    // Supabase renvoie 1000 lignes maximum par requête
    for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("bands").select("*").order("id").range(from, from + 999);
        if (error) throw error;
        all.push(...data);
        if (data.length < 1000) break;
    }
    return all.map(b => ({
        id: b.id,
        name: b.name,
        origin: b.origin,
        year: b.year,
        yearEnd: b.year_end,
        updatedAt: b.updated_at,
        genre: b.genres,
        anecdote: b.anecdote,
        membres: b.members,
        detailPage: `groupe.html?id=${encodeURIComponent(b.id)}`
    }));
}


// Une image par groupe pour la vignette : le logo en priorité, sinon la première photo
async function loadThumbs() {
    const map = new Map();
    for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("band_media").select("band_id,kind,path").order("created_at").range(from, from + 999);
        if (error) { console.warn("Vignettes indisponibles :", error.message); break; }
        data.forEach(m => { if (!map.has(m.band_id) || m.kind === "logo") map.set(m.band_id, m.path); });
        if (data.length < 1000) break;
    }
    return map;
}

document.addEventListener("DOMContentLoaded", async () => {
    const $ = id => document.getElementById(id);
    const list = $("list"), searchBar = $("searchBar"), sentinel = $("sentinel");
    const paysFilter = $("paysFilter"), anneeFilter = $("anneeFilter"), statusFilter = $("statusFilter"), sortOrder = $("sortOrder");
    const BATCH = 24; // cartes créées à chaque fois qu'on approche du bas

    let bands = [], loadError = false, thumbs = new Map();
    let shown = [], rendered = 0, favoritesOnly = false;
    let favorites = [];
    try { favorites = JSON.parse(localStorage.getItem("favorites")) || []; } catch (e) {} // identifiants des groupes

    list.textContent = "Chargement des groupes…";
    try {
        [bands, thumbs] = await Promise.all([loadBands(), loadThumbs()]);
    } catch (err) {
        console.error("Chargement impossible :", err);
        loadError = true;
    }
    bands.sort((a, b) => a.name.localeCompare(b.name));

    // ---------- Favoris : dans le navigateur, et dans le compte si connecté ----------
    let userId = null;
    const ids = new Set(bands.map(b => String(b.id)));
    // les anciens favoris étaient enregistrés par nom
    const toIds = values => [...new Set(values.map(v => ids.has(v) ? v : String(bands.find(b => b.name === v)?.id ?? "")).filter(Boolean))];
    if (!loadError) favorites = toIds(favorites);

    function storeFavorites() {
        try { localStorage.setItem("favorites", JSON.stringify(favorites)); } catch (err) {}
    }
    async function saveFavorites() {
        if (!userId) return;
        const { error } = await db.from("user_favorites").upsert({ user_id: userId, band_ids: favorites });
        if (error) console.warn("Favoris non enregistrés :", error.message);
    }
    async function syncFavorites(session) {
        let owner = null;
        try { owner = localStorage.getItem("favOwner"); } catch (err) {}
        if (!session) {
            userId = null;
            if (!owner) return;
            favorites = []; // déconnexion : les favoris privés ne restent pas sur l'appareil
        } else {
            const { data, error } = await db.from("user_favorites").select("band_ids").eq("user_id", session.user.id).maybeSingle();
            if (error || loadError) return;
            userId = session.user.id;
            // première fois : on reprend les favoris du navigateur, sauf s'ils sont à un autre compte
            if (data) favorites = data.band_ids.filter(id => ids.has(id));
            else { if (owner && owner !== userId) favorites = []; await saveFavorites(); }
        }
        try { userId ? localStorage.setItem("favOwner", userId) : localStorage.removeItem("favOwner"); } catch (err) {}
        storeFavorites();
        document.querySelectorAll(".favorite-btn").forEach(s => s.classList.toggle("active", favorites.includes(s.dataset.band)));
        if (favoritesOnly) apply();
    }

    const genresOf = b => [].concat(b.genre);
    const countryOf = b => b.origin.split(",").pop().trim();
    const period = b => `${b.year ?? "?"} – ${b.yearEnd ?? "aujourd'hui"}`;

    initAdvent(bands, thumbs, b => openBand(b));
    const reco = initReco({ bands, thumbs, openBand: b => openBand(b), getFavorites: () => favorites });

    // ---------- Filtres ----------
    function fill(select, values) {
        values.forEach(v => select.add(new Option(v, v)));
    }
    fill(paysFilter, [...new Set(bands.map(countryOf).filter(Boolean))].sort());
    fill(anneeFilter, [...new Set(bands.map(b => b.year).filter(Boolean))].sort((a, b) => a - b));

    // genres les plus fréquents en premier : barre à flèches + menu à cocher dans les filtres
    const selected = new Set(); // vide = tous les genres
    const count = new Map();
    bands.forEach(b => genresOf(b).forEach(g => count.set(g, (count.get(g) || 0) + 1)));
    const allGenres = [...count.keys()].sort((a, b) => count.get(b) - count.get(a));

    ["", ...allGenres].forEach(g => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip";
        chip.textContent = g || "Tous";
        chip.dataset.genre = g;
        chip.onclick = () => {
            selected.clear();
            if (g) selected.add(g);
            syncGenres();
        };
        $("chips").appendChild(chip);
    });
    $("chipsLeft").onclick = () => $("chips").scrollBy({ left: -300, behavior: "smooth" });
    $("chipsRight").onclick = () => $("chips").scrollBy({ left: 300, behavior: "smooth" });

    [...allGenres].sort((a, b) => a.localeCompare(b)).forEach(g => {
        const label = document.createElement("label");
        const box = Object.assign(document.createElement("input"), { type: "checkbox", value: g });
        box.onchange = () => {
            box.checked ? selected.add(g) : selected.delete(g);
            syncGenres();
        };
        label.append(box, `${g} (${count.get(g)})`);
        $("genreList").appendChild(label);
    });
    $("genreClear").onclick = () => { selected.clear(); syncGenres(); };

    function markGenres() {
        document.querySelectorAll("#chips .chip").forEach(c => c.classList.toggle("active",
            c.dataset.genre ? selected.has(c.dataset.genre) : !selected.size));
        document.querySelectorAll("#genreList input").forEach(i => { i.checked = selected.has(i.value); });
        $("genreSummary").textContent = !selected.size ? "Tous les genres"
            : selected.size === 1 ? [...selected][0] : `${selected.size} genres`;
    }
    function syncGenres() { markGenres(); apply(); }
    markGenres();

    // ---------- Vue affichée : groupes, albums, EP… ----------
    let view = "bands", albums = null; // les sorties ne sont chargées qu'à la première demande
    const VIEWS = { bands: "Groupes affichés", album: "Albums affichés", ep: "EP affichés", single: "Singles affichés", other: "Sorties affichées" };
    const inView = a => view === "other" ? ["live", "compilation", "demo"].includes(a.kind) : a.kind === view;
    const byId = new Map(bands.map(b => [b.id, b]));

    function fillYears() {
        const years = view === "bands" ? bands.map(b => b.year) : (albums || []).filter(inView).map(a => a.year);
        const current = anneeFilter.value;
        anneeFilter.length = 1;
        fill(anneeFilter, [...new Set(years.filter(Boolean))].sort((a, b) => a - b));
        anneeFilter.value = [...anneeFilter.options].some(o => o.value === current) ? current : "allAnnees";
    }

    async function setView(name) {
        view = name;
        document.querySelectorAll("#viewSwitch [data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === name));
        $("countLabel").textContent = VIEWS[name];
        history.replaceState(history.state, "", address({ vue: name === "bands" ? null : name }));
        if (name !== "bands" && !albums) {
            list.textContent = "Chargement des sorties…";
            $("countNumber").textContent = "…";
            observer.unobserve(sentinel);
            rendered = 0; shown = [];
            try { albums = (await loadAlbums()).sort((a, b) => a.title.localeCompare(b.title)); }
            catch (err) { if (view === name) list.textContent = "La discographie est indisponible pour l'instant."; return; }
            if (view !== name) return;
        }
        fillYears();
        apply();
    }
    document.querySelectorAll("#viewSwitch [data-view]").forEach(b => b.onclick = () => setView(b.dataset.view));
    window.addEventListener("albums-changed", () => { albums = null; });

    function apply() {
        if (view !== "bands" && !albums) return setView(view);
        const text = searchBar.value.trim().toLowerCase();
        const matches = (b, year) =>
            (!selected.size || genresOf(b).some(g => selected.has(g))) &&
            (paysFilter.value === "allPays" || countryOf(b) === paysFilter.value) &&
            (anneeFilter.value === "allAnnees" || year == anneeFilter.value) &&
            (statusFilter.value === "allStatus" || (statusFilter.value === "actif") === (b.yearEnd === null)) &&
            (!favoritesOnly || favorites.includes(String(b.id)));
        // une sortie garde le genre, le pays et le statut de son groupe ; l'année est la sienne
        shown = view === "bands"
            ? bands.filter(b => b.name.toLowerCase().includes(text) && matches(b, b.year))
            : albums.filter(a => {
                const b = byId.get(a.band_id);
                return b && inView(a) && `${a.title} ${b.name}`.toLowerCase().includes(text) && matches(b, a.year);
            });
        // tri par date de modification de la fiche (une sortie suit celle de son groupe) ; sinon ordre alphabétique
        if (sortOrder.value !== "name") {
            const time = x => Date.parse((view === "bands" ? x : byId.get(x.band_id)).updatedAt) || 0;
            const way = sortOrder.value === "asc" ? 1 : -1;
            shown.sort((x, y) => way * (time(x) - time(y)));
        }
        $("countNumber").textContent = shown.length;
        $("clearSearch").classList.toggle("show", !!searchBar.value);
        $("homeBtn").classList.toggle("active", !favoritesOnly);
        $("favoritesBtn").classList.toggle("active", favoritesOnly);
        list.innerHTML = "";
        rendered = 0;
        window.scrollTo(0, 0);
        if (loadError) list.textContent = "Impossible de charger les groupes. Réessayez dans un instant.";
        else if (!shown.length) list.textContent = view !== "bands" ? "Rien à afficher. Ouvrez un groupe pour compléter sa discographie."
            : favoritesOnly ? "Aucun favori ne correspond." : "Aucun groupe trouvé.";
        else renderMore();
    }

    // ---------- Grille générée au défilement ----------
    function thumb(b) {
        const path = thumbs.get(b.id);
        if (path) {
            const url = db.storage.from("band-media").getPublicUrl(path).data.publicUrl;
            return `<img src="${esc(url)}" alt="" loading="lazy">`;
        }
        return `<span class="thumb-name">${esc(b.name)}</span>`;
    }
    const star = b => `<button type="button" class="favorite-btn ${favorites.includes(String(b.id)) ? "active" : ""}" data-band="${esc(b.id)}" aria-label="Favori">★</button>`;

    function albumCard(a) {
        const b = byId.get(a.band_id);
        const url = albumCover(a);
        const cover = url ? `<img src="${esc(url)}" alt="" loading="lazy" data-cover="${esc(a.title)}">`
            : `<span class="thumb-name">${esc(a.title)}</span>`;
        return `<article class="card" data-id="${esc(b.id)}" data-album="${esc(a.id)}">
            <button type="button" class="thumb" aria-label="${esc(a.title)}, ${esc(b.name)}">${cover}
                <span class="sleeve-foot"><span>${esc(a.year ?? "?")}</span><span>${ALBUM_KINDS[a.kind]}</span></span>
            </button>
            <div class="meta"><div class="meta-text"><h3>${esc(a.title)}</h3><p>${esc(b.name)}</p></div></div>
        </article>`;
    }

    function renderMore() {
        const next = shown.slice(rendered, rendered + BATCH);
        list.insertAdjacentHTML("beforeend", view !== "bands" ? next.map(albumCard).join("") : next.map(b => `
            <article class="card" data-id="${esc(b.id)}">
                <button type="button" class="thumb" aria-label="${esc(b.name)}">
                    ${thumb(b)}
                    <span class="sleeve-foot"><span>${esc(b.year ?? "?")}${b.yearEnd ? "–" + esc(b.yearEnd) : ""}</span><span>${esc(countryOf(b))}</span></span>
                </button>
                <div class="meta">
                    <div class="meta-text">
                        <h3>${esc(b.name)}</h3>
                        <p>${esc(genresOf(b).join(" / "))}</p>
                    </div>
                    ${star(b)}
                </div>
            </article>`).join(""));
        rendered += next.length;
        // relance l'observation : le bas est peut-être encore visible
        observer.unobserve(sentinel);
        if (rendered < shown.length) observer.observe(sentinel);
    }
    const observer = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting && rendered < shown.length) renderMore();
    }, { rootMargin: "600px" });

    // ---------- Fiche d'un groupe ----------
    const dialog = $("viewDialog");
    function address(changes) {
        const url = new URL(location.href);
        for (const [name, value] of Object.entries(changes)) value ? url.searchParams.set(name, value) : url.searchParams.delete(name);
        return url;
    }
    async function share(b) {
        const url = new URL(location.pathname, location.origin);
        url.searchParams.set("groupe", b.id);
        const album = new URL(location.href).searchParams.get("album");
        if (album) url.searchParams.set("album", album);
        try {
            if (navigator.share) return await navigator.share({ title: b.name + " – Melalopedia", url: url.href });
            await navigator.clipboard.writeText(url.href);
            alert("Lien copié.");
        } catch (err) {
            if (err.name !== "AbortError") prompt("Copiez ce lien :", url.href);
        }
    }
    // fermer la fiche retire son adresse ; le bouton « retour » ferme la fiche
    dialog.addEventListener("close", () => {
        if (history.state?.fiche) history.back();
        else history.replaceState(null, "", address({ groupe: null, album: null }));
    });
    function followAddress() {
        const params = new URLSearchParams(location.search);
        const b = bands.find(x => String(x.id) === params.get("groupe"));
        if (b) openBand(b, params.get("album"), true);
        else if (dialog.open) dialog.close();
    }
    window.addEventListener("popstate", followAddress);

    function openBand(b, albumId, fromAddress) {
        if (!fromAddress) {
            const url = address({ groupe: b.id, album: albumId });
            history.state?.fiche ? history.replaceState({ fiche: true }, "", url) : history.pushState({ fiche: true }, "", url);
        }
        $("viewBody").innerHTML = `<div class="view-cols"><nav class="disco" aria-label="Discographie"></nav><section>
            <div class="thumb">${thumb(b)}</div>
            <div class="band-header"><h2>${esc(b.name)}</h2>${star(b)}</div>
            <p><strong>Origine :</strong> ${esc(b.origin)}</p>
            <p><strong>Période d'activité :</strong> ${esc(period(b))}</p>
            <p><strong>Genre(s) :</strong> ${esc(genresOf(b).join(", "))}</p>
            <p><strong>Anecdote :</strong> ${esc(b.anecdote)}</p>
            <p><strong>Membres actuels :</strong> ${esc(b.membres.join(", "))}</p>
            <div class="row">
                <a href="${b.detailPage}" class="theme-btn">Page détail</a>
                <button type="button" class="theme-btn edit-btn" data-id="${esc(b.id)}">Modifier</button>
            </div></section><aside class="reviews"></aside></div>`;
        $("viewBody").querySelector("section .row").append(listenButton(b.id), reportButton("band", b.id, b.id),
            Object.assign(document.createElement("button"), { type: "button", className: "theme-btn listen-btn", textContent: "Partager", onclick: () => share(b) }));
        const aside = $("viewBody").querySelector(".reviews");
        if (!albumId) showReviews(b.id, aside);
        showDiscography(b.id, $("viewBody").querySelector(".disco"), aside, albumId);
        if (!dialog.open) dialog.showModal();
        reco.seen(b.id);
    }

    list.addEventListener("click", e => {
        const card = e.target.closest(".card");
        if (card && !e.target.closest(".favorite-btn")) openBand(bands.find(b => String(b.id) === card.dataset.id), card.dataset.album);
    });

    document.addEventListener("click", e => {
        const btn = e.target.closest(".favorite-btn");
        if (!btn) return;
        const name = btn.dataset.band;
        const add = !favorites.includes(name);
        favorites = add ? [...favorites, name] : favorites.filter(n => n !== name);
        storeFavorites();
        saveFavorites();
        document.querySelectorAll(".favorite-btn").forEach(s => {
            if (s.dataset.band === name) s.classList.toggle("active", add);
        });
        if (favoritesOnly && !add) apply();
    });

    // ---------- Menu et recherche ----------
    searchBar.addEventListener("input", apply);
    $("clearSearch").onclick = () => { searchBar.value = ""; apply(); };
    [paysFilter, anneeFilter, statusFilter, sortOrder].forEach(s => s.addEventListener("change", apply));
    $("homeBtn").onclick = () => { favoritesOnly = false; apply(); };
    $("favoritesBtn").onclick = () => { favoritesOnly = true; apply(); };
    const openItem = x => view === "bands" ? openBand(x) : openBand(byId.get(x.band_id), x.id);
    $("randomBtn").onclick = () => {
        if (shown.length) openItem(shown[Math.floor(Math.random() * shown.length)]);
        else alert("Rien de disponible avec ces filtres !");
    };
    $("firstBtn").onclick = () => { if (shown.length) openItem(shown[0]); };
    $("menuBtn").onclick = () => document.body.classList.toggle("menu-toggled");

    apply();
    const start = new URLSearchParams(location.search);
    if (Object.hasOwn(VIEWS, start.get("vue") || "")) setView(start.get("vue"));
    followAddress();
    db.auth.onAuthStateChange((event, session) => {
        if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT"].includes(event)) setTimeout(async () => {
            await syncFavorites(session);
            if (!loadError) await reco.update(session?.user.id);
        }, 0);
    });
});
