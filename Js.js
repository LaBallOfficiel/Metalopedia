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
    const paysFilter = $("paysFilter"), anneeFilter = $("anneeFilter"), statusFilter = $("statusFilter");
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
        document.querySelectorAll(".chip").forEach(c => c.classList.toggle("active",
            c.dataset.genre ? selected.has(c.dataset.genre) : !selected.size));
        document.querySelectorAll("#genreList input").forEach(i => { i.checked = selected.has(i.value); });
        $("genreSummary").textContent = !selected.size ? "Tous les genres"
            : selected.size === 1 ? [...selected][0] : `${selected.size} genres`;
    }
    function syncGenres() { markGenres(); apply(); }
    markGenres();

    function apply() {
        const text = searchBar.value.trim().toLowerCase();
        shown = bands.filter(b =>
            b.name.toLowerCase().includes(text) &&
            (!selected.size || genresOf(b).some(g => selected.has(g))) &&
            (paysFilter.value === "allPays" || countryOf(b) === paysFilter.value) &&
            (anneeFilter.value === "allAnnees" || b.year == anneeFilter.value) &&
            (statusFilter.value === "allStatus" || (statusFilter.value === "actif") === (b.yearEnd === null)) &&
            (!favoritesOnly || favorites.includes(String(b.id))));
        $("countNumber").textContent = shown.length;
        $("clearSearch").classList.toggle("show", !!searchBar.value);
        $("homeBtn").classList.toggle("active", !favoritesOnly);
        $("favoritesBtn").classList.toggle("active", favoritesOnly);
        list.innerHTML = "";
        rendered = 0;
        window.scrollTo(0, 0);
        if (loadError) list.textContent = "Impossible de charger les groupes. Réessayez dans un instant.";
        else if (!shown.length) list.textContent = favoritesOnly ? "Aucun favori ne correspond." : "Aucun groupe trouvé.";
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

    function renderMore() {
        const next = shown.slice(rendered, rendered + BATCH);
        list.insertAdjacentHTML("beforeend", next.map(b => `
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
    function openBand(b) {
        $("viewBody").innerHTML = `<div class="view-cols"><section>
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
        $("viewBody").querySelector(".row").append(listenButton(b.id), reportButton("band", b.id, b.id));
        showReviews(b.id, $("viewBody").querySelector(".reviews"));
        $("viewDialog").showModal();
    }

    list.addEventListener("click", e => {
        const card = e.target.closest(".card");
        if (card && !e.target.closest(".favorite-btn")) openBand(bands.find(b => String(b.id) === card.dataset.id));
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
    [paysFilter, anneeFilter, statusFilter].forEach(s => s.addEventListener("change", apply));
    $("homeBtn").onclick = () => { favoritesOnly = false; apply(); };
    $("favoritesBtn").onclick = () => { favoritesOnly = true; apply(); };
    $("randomBtn").onclick = () => {
        if (shown.length) openBand(shown[Math.floor(Math.random() * shown.length)]);
        else alert("Aucun groupe disponible avec ces filtres !");
    };
    $("firstBtn").onclick = () => { if (shown.length) openBand(shown[0]); };
    $("menuBtn").onclick = () => document.body.classList.toggle("menu-toggled");

    apply();
    db.auth.onAuthStateChange((event, session) => {
        if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT"].includes(event)) setTimeout(() => syncFavorites(session), 0);
    });
});
