// Découverte du jour : estime les goûts du membre et propose un groupe par jour.
// Signaux : favoris, notes, liste « À écouter », fiches consultées. Le calcul se fait dans le navigateur.
function initReco({ bands, thumbs, openBand, getFavorites }) {
    const button = document.getElementById("recoBtn");
    const byId = new Map(bands.map(b => [String(b.id), b]));
    let user = null;

    const read = key => { try { return JSON.parse(localStorage.getItem(`reco-${key}-${user}`)); } catch { return null; } };
    const write = (key, value) => { try { localStorage.setItem(`reco-${key}-${user}`, JSON.stringify(value)); } catch { /* stockage bloqué */ } };
    const today = () => (window.TODAY || new Date()).toLocaleDateString("fr-CA"); // AAAA-MM-JJ, heure locale

    const genresOf = b => [].concat(b.genre).filter(Boolean);
    const countryOf = b => b.origin.split(",").pop().trim();
    const decadeOf = b => b.year ? Math.floor(b.year / 10) * 10 : null;
    // « Progressive Death Metal » est parent de « Melodic Death Metal » par le mot « death »
    const wordsOf = genre => genre.toLowerCase().split(/[\s-]+/).filter(w => !["metal", "rock", "post", "progressive", "melodic", "technical"].includes(w));

    function seen(bandId) {
        if (!user) return;
        const views = read("vues") || {};
        views[bandId] = Math.min((views[bandId] || 0) + 1, 4);
        write("vues", views);
    }

    // poids de chaque groupe déjà connu : positif s'il plaît, négatif sinon
    async function tastes() {
        const weights = new Map();
        const add = (id, w) => { if (id != null) weights.set(String(id), (weights.get(String(id)) || 0) + w); };
        const [reviews, listen, albums] = await Promise.all([
            db.from("band_reviews").select("band_id,rating").eq("user_id", user),
            db.from("listen_list").select("band_id").eq("user_id", user),
            db.from("album_reviews").select("rating,albums(band_id)").eq("user_id", user)
        ]);
        const byRating = { 1: -4, 2: -2, 3: 0.5, 4: 2, 5: 4 };
        (reviews.data || []).forEach(r => add(r.band_id, byRating[r.rating] ?? 0));
        (albums.data || []).forEach(r => add(r.albums?.band_id, (byRating[r.rating] ?? 0) / 2));
        (listen.data || []).forEach(r => add(r.band_id, 2));
        getFavorites().forEach(id => add(id, 3));
        Object.entries(read("vues") || {}).forEach(([id, n]) => add(id, n * 0.5));
        (read("refus") || []).forEach(id => add(id, -3));
        return weights;
    }

    function model(weights) {
        const genres = new Map(), words = new Map(), countries = new Map(), decades = new Map();
        const add = (map, key, w) => { if (key != null) map.set(key, (map.get(key) || 0) + w); };
        for (const [id, w] of weights) {
            const b = byId.get(id);
            if (!b) continue;
            genresOf(b).forEach(g => { add(genres, g, w); wordsOf(g).forEach(x => add(words, x, w)); });
            add(countries, countryOf(b), w);
            add(decades, decadeOf(b), w);
        }
        // ramené entre -1 et 1 pour que les critères restent comparables
        const scale = map => {
            const max = Math.max(1, ...[...map.values()].map(Math.abs));
            return key => (map.get(key) || 0) / max;
        };
        const genre = scale(genres), word = scale(words), country = scale(countries), decade = scale(decades);
        const best = values => values.length ? Math.max(...values) : 0;
        return b => ({
            genre: best(genresOf(b).map(genre)),
            word: best(genresOf(b).flatMap(wordsOf).map(word)),
            country: country(countryOf(b)),
            decade: decade(decadeOf(b))
        });
    }

    // même tirage toute la journée pour un même membre
    function random(seed) {
        let h = 2166136261;
        for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
        h = Math.imul(h ^ (h >>> 15), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }

    async function pick() {
        const weights = await tastes();
        const past = read("passe") || [];
        const unknown = bands.filter(b => !weights.has(String(b.id)));
        let pool = unknown.filter(b => !past.includes(String(b.id)));
        if (!pool.length) pool = unknown; // tout a déjà été proposé : on recommence
        if (!pool.length) return null;

        const seed = `${user}|${today()}|${(read("refus") || []).length}`;
        const liked = [...weights].some(([, w]) => w > 0);
        const of = model(weights);
        const scored = pool.map(b => ({ b, s: of(b) }));
        // un jour sur quatre environ : un pas de côté, hors des genres habituels
        const explore = liked && random("explore" + seed) < 0.25;
        let list = !liked ? scored : explore
            ? scored.filter(x => x.s.genre <= 0 && (x.s.word > 0 || x.s.country > 0))
            : scored.filter(x => x.s.genre > 0 || x.s.word > 0);
        if (!list.length) list = scored;
        const total = s => 3 * s.genre + 1.5 * s.word + 0.5 * s.country + 0.4 * s.decade;
        if (liked) list = list.sort((x, y) => total(y.s) - total(x.s)).slice(0, 15);
        const { b, s } = list[Math.floor(random(seed) * list.length)];

        const shared = genresOf(b)[0] || "metal";
        const reason = !liked ? "Au hasard pour commencer : notez des groupes ou ajoutez des favoris pour des propositions à votre goût."
            : explore ? `Pour changer un peu : du ${shared}, proche de ce que vous écoutez.`
            : s.genre > 0 ? `Parce que vous appréciez le genre ${genresOf(b).join(" / ")}.`
            : s.word > 0 ? `Un genre voisin de vos goûts : ${shared}.`
            : "Un groupe que vous n'avez pas encore croisé.";
        write("passe", [...past, String(b.id)].slice(-60));
        const choice = { date: today(), id: String(b.id), reason };
        write("jour", choice);
        return choice;
    }

    async function current() {
        const saved = read("jour");
        return saved?.date === today() && byId.has(saved.id) ? saved : pick();
    }

    function show(choice) {
        document.getElementById("recoDialog")?.remove();
        const b = byId.get(choice.id), path = thumbs.get(b.id);
        const image = path ? `<img src="${esc(db.storage.from("band-media").getPublicUrl(path).data.publicUrl)}" alt="">` : "";
        document.body.insertAdjacentHTML("beforeend", `<dialog id="recoDialog">
            <p class="muted">Découverte du jour</p>
            ${image}
            <h2>${esc(b.name)}</h2>
            <p>${esc(genresOf(b).join(" / "))} · ${esc(b.origin)}</p>
            <p class="muted">${esc(choice.reason)}</p>
            <div class="row">
                <button type="button" class="theme-btn" data-do="open">Découvrir</button>
                <button type="button" class="theme-btn" data-do="skip">Pas pour moi</button>
                <button type="button" class="theme-btn" data-do="close">Fermer</button>
            </div>
        </dialog>`);
        const dialog = document.getElementById("recoDialog");
        dialog.onclick = async e => {
            const action = e.target.dataset.do;
            if (!action) return;
            dialog.close();
            if (action === "open") openBand(b);
            if (action === "skip") {
                write("refus", [...(read("refus") || []), choice.id].slice(-200));
                const next = await pick();
                if (next) show(next);
            }
        };
        dialog.showModal();
    }

    button.onclick = async () => {
        const choice = await current();
        choice ? show(choice) : alert("Vous avez déjà exploré tout le répertoire !");
    };

    // appelé à chaque changement de connexion
    async function update(userId) {
        const changed = userId !== user;
        user = userId || null;
        button.hidden = !user;
        if (!user) return document.getElementById("recoDialog")?.remove();
        if (!changed || read("vu") === today()) return;
        const choice = await current();
        // pas par-dessus une fiche ou une autre fenêtre : ce sera pour la prochaine visite
        if (!choice || document.querySelector("dialog[open]")) return;
        write("vu", today());
        show(choice);
    }

    return { seen, update };
}
