// Discographie : vues Albums / EP / Singles de l'accueil et colonne de gauche de la fiche
(() => {
    const KINDS = { album: "Album", ep: "EP", single: "Single", live: "Live", compilation: "Compilation", demo: "Démo" };
    const el = (tag, props = {}, ...children) => {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children);
        return node;
    };
    const stars = n => "★".repeat(n) + `<span class="off">${"★".repeat(5 - n)}</span>`;
    window.ALBUM_KINDS = KINDS;

    window.loadAlbums = async () => {
        const all = [];
        for (let from = 0; ; from += 1000) {
            const { data, error } = await db.from("albums").select("*").order("id").range(from, from + 999);
            if (error) throw error;
            all.push(...data);
            if (data.length < 1000) return all;
        }
    };

    // liste des sorties dans la colonne de gauche ; un clic affiche les avis de la sortie à droite
    window.showDiscography = async (bandId, box, aside, focus) => {
        const back = () => { select(null); showReviews(bandId, aside); };
        const select = id => {
            box.querySelectorAll("[data-album]").forEach(b => b.classList.toggle("active", b.dataset.album === id));
            const url = new URL(location.href);
            if (!url.searchParams.has("groupe")) return;
            id ? url.searchParams.set("album", id) : url.searchParams.delete("album");
            history.replaceState(history.state, "", url);
        };
        box.innerHTML = "<h3>Discographie</h3><p class='muted'>Chargement…</p>";
        const { data: albums, error } = await db.from("albums").select("*").eq("band_id", bandId).order("year");
        if (error) return box.innerHTML = "<h3>Discographie</h3><p class='muted'>Indisponible pour l'instant.</p>";
        const marks = albums.length ? (await db.from("album_reviews").select("album_id,rating").in("album_id", albums.map(a => a.id))).data || [] : [];
        const user = (await db.auth.getSession()).data.session?.user.id;

        box.replaceChildren(el("h3", { textContent: "Discographie" }));
        for (const [kind, label] of Object.entries(KINDS)) {
            const list = albums.filter(a => a.kind === kind);
            if (!list.length) continue;
            box.append(el("h4", { textContent: label }));
            for (const a of list) {
                const notes = marks.filter(m => m.album_id === a.id);
                const average = notes.length ? " · ★ " + (notes.reduce((s, m) => s + m.rating, 0) / notes.length).toFixed(1).replace(".", ",") : "";
                const url = albumCover(a);
                const cover = url ? el("img", { src: url, alt: "", loading: "lazy" }) : el("span", { className: "disc-dot" });
                if (url) { cover.dataset.cover = ""; cover.dataset.fallback = "disc-dot"; }
                const item = el("button", { type: "button", className: "disc-item" }, cover,
                    el("span", {}, el("strong", { textContent: a.title }), el("small", { textContent: `${a.year ?? "?"}${average}` })));
                item.dataset.album = a.id;
                item.onclick = () => { select(a.id); albumReviews(a, bandId, aside, back); };
                box.append(item);
            }
        }
        if (!albums.length) box.append(el("p", { className: "muted", textContent: "Aucune sortie pour l'instant." }));
        const reload = () => showDiscography(bandId, box, aside);
        if (user) box.append(el("button", { type: "button", className: "theme-btn mb-btn", textContent: "Importer depuis MusicBrainz", onclick: async () => {
            const { data } = await db.from("bands").select("name").eq("id", bandId).single();
            openImport(bandId, data.name, reload);
        } }), quickAdd(bandId, reload));
        else box.append(el("p", { className: "muted", textContent: "Connectez-vous pour en ajouter." }));

        const wanted = albums.find(a => a.id === focus);
        if (wanted) { select(wanted.id); albumReviews(wanted, bandId, aside, back); }
    };

    // ajout rapide sans quitter la fiche (la pochette s'ajoute sur la page détail)
    function quickAdd(bandId, done) {
        const form = el("form", { className: "review-form" });
        form.innerHTML = `<input name="title" placeholder="Titre" maxlength="150" required>
            <input name="year" type="number" min="1900" max="2100" placeholder="Année">
            <select name="kind" aria-label="Type">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
            <button class="theme-btn">Ajouter</button><p class="muted" role="status"></p>`;
        form.onsubmit = async e => {
            e.preventDefault();
            form.querySelector("button").disabled = true;
            const { error } = await db.from("albums").insert({ band_id: bandId, title: form.elements.title.value.trim(),
                year: form.elements.year.value ? Number(form.elements.year.value) : null, kind: form.elements.kind.value });
            form.querySelector("button").disabled = false;
            if (error) return form.querySelector("p").textContent = error.code === "23505" ? "Déjà dans la discographie." : error.message;
            window.dispatchEvent(new Event("albums-changed"));
            done();
        };
        return el("details", {}, el("summary", { textContent: "+ Ajouter une sortie" }), form);
    }

    async function albumReviews(album, bandId, aside, back) {
        aside.dataset.album = album.id;
        aside.innerHTML = "<p class='muted'>Chargement…</p>";
        const [{ data, error }, { data: auth }, role] = await Promise.all([
            db.from("album_reviews").select("*").eq("album_id", album.id).order("updated_at", { ascending: false }),
            db.auth.getSession(), myRole()
        ]);
        if (aside.dataset.album !== album.id) return; // un autre choix a été fait entre-temps
        const user = auth.session?.user.id;
        const ids = (data || []).map(r => r.user_id);
        const people = new Map(ids.length ? ((await db.from("profiles").select("id,username").in("id", ids)).data || []).map(p => [p.id, p.username]) : []);
        const mine = data?.find(r => r.user_id === user);

        aside.innerHTML = `<button type="button" class="link-btn">← Avis sur le groupe</button>
            <h3>${esc(album.title)}</h3><p class="muted">${KINDS[album.kind]} · ${esc(album.year ?? "année inconnue")}</p>
            <div class="row"></div>
            ${error ? "<p class='muted'>Les avis sont indisponibles.</p>" : user ? `<form class="review-form">
                <div class="rate" role="radiogroup" aria-label="Note">${[5, 4, 3, 2, 1].map(n =>
                    `<input type="radio" name="rating" id="d${n}" value="${n}" ${mine?.rating === n ? "checked" : ""} required><label for="d${n}" title="${n} / 5">★</label>`).join("")}</div>
                <textarea name="comment" maxlength="1000" rows="3" placeholder="Votre commentaire sur cette sortie">${esc(mine?.comment ?? "")}</textarea>
                <button class="theme-btn">${mine ? "Modifier mon avis" : "Publier"}</button>
                <p class="muted" role="status"></p>
            </form>` : "<p class='muted'>Connectez-vous pour noter et commenter.</p>"}
            <ul></ul>`;
        aside.querySelector(".link-btn").onclick = () => { delete aside.dataset.album; back(); };
        aside.querySelector(".row").append(listenButton(bandId, album.id), reportButton("album", album.id, bandId));

        for (const r of data || []) {
            const item = el("li");
            item.innerHTML = `<div><a class="who" href="profil.html?id=${encodeURIComponent(r.user_id)}"><strong>${esc(people.get(r.user_id) || "Membre")}</strong></a><span class="stars">${stars(r.rating)}</span></div>${r.comment ? `<p>${esc(r.comment)}</p>` : ""}`;
            if (r.user_id !== user) item.append(reportButton("album_review", r.id, bandId));
            if (r.user_id === user || role) item.append(el("button", { type: "button", className: "link-btn", textContent: "Supprimer", onclick: async () => {
                if (!confirm("Supprimer cet avis ?")) return;
                const res = await db.from("album_reviews").delete().eq("id", r.id);
                if (res.error) return alert(res.error.message);
                albumReviews(album, bandId, aside, back);
            } }));
            aside.querySelector("ul").append(item);
        }
        const form = aside.querySelector("form");
        if (form) form.onsubmit = async e => {
            e.preventDefault();
            const res = await db.from("album_reviews").upsert({ album_id: album.id, user_id: user,
                rating: Number(form.elements.rating.value), comment: form.elements.comment.value.trim() }, { onConflict: "album_id,user_id" });
            if (res.error) return form.querySelector("p").textContent = res.error.message;
            albumReviews(album, bandId, aside, back);
        };
    }
})();
