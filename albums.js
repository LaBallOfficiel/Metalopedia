// Discographie d'un groupe (page détail) avec notes et commentaires par album
(async () => {
    const box = document.getElementById("albums"), form = document.getElementById("albumForm");
    const bandId = new URLSearchParams(location.search).get("id");
    const bucket = db.storage.from("band-media");
    const KINDS = { album: "Album", ep: "EP", single: "Single", live: "Live", compilation: "Compilation", demo: "Démo" };
    const user = (await db.auth.getSession()).data.session?.user.id;
    const role = await myRole();
    const opened = new Set();
    let editing = null;

    const el = (tag, props = {}, ...children) => {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children);
        return node;
    };
    const stars = n => "★".repeat(n) + `<span class="off">${"★".repeat(5 - n)}</span>`;
    const say = text => { document.getElementById("albumMsg").textContent = text; };

    async function refresh() {
        const { data: albums, error } = await db.from("albums").select("*").eq("band_id", bandId).order("year");
        if (error) return box.replaceChildren(el("p", { className: "muted", textContent: "La discographie est indisponible pour l'instant." }));
        const reviews = albums.length
            ? (await db.from("album_reviews").select("*").in("album_id", albums.map(a => a.id)).order("updated_at", { ascending: false })).data || []
            : [];
        const ids = [...new Set(reviews.map(r => r.user_id))];
        const people = new Map(ids.length ? ((await db.from("profiles").select("id,username").in("id", ids)).data || []).map(p => [p.id, p.username]) : []);
        box.replaceChildren(...albums.map(a => draw(a, reviews.filter(r => r.album_id === a.id), people)));
        if (!albums.length) box.append(el("p", { className: "muted", textContent: "Aucun album pour l'instant. Connectez-vous puis cliquez sur « Modifier » pour en ajouter." }));
    }

    function draw(album, reviews, people) {
        const average = reviews.length ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1).replace(".", ",") + " / 5" : "Pas encore noté";
        const cover = el("span", { className: "album-cover" });
        const url = albumCover(album);
        const picture = url ? el("img", { src: url, alt: "", loading: "lazy" }) : el("span", { textContent: album.title });
        if (url) { picture.dataset.cover = album.title; picture.dataset.fallback = "cover-title"; }
        cover.append(picture);
        const toggle = el("button", { type: "button", className: "theme-btn", textContent: `Avis (${reviews.length})` });
        const actions = el("div", { className: "row" }, toggle, listenButton(bandId, album.id), reportButton("album", album.id, bandId));
        if (user) {
            const edit = el("button", { type: "button", className: "theme-btn edit-only", textContent: "✎", title: "Modifier l'album" });
            edit.onclick = () => {
                editing = album.id;
                form.elements.title.value = album.title;
                form.elements.year.value = album.year ?? "";
                form.elements.kind.value = album.kind;
                document.getElementById("albumSave").textContent = "Enregistrer";
                form.scrollIntoView({ block: "center" });
            };
            actions.append(edit);
            if (role || album.created_by === user) {
                const remove = el("button", { type: "button", className: "theme-btn edit-only", textContent: "✕", title: "Supprimer l'album" });
                remove.onclick = async () => {
                    if (!confirm(`Supprimer « ${album.title} » et ses avis ?`)) return;
                    const { error } = await db.from("albums").delete().eq("id", album.id);
                    if (error) return say(error.message);
                    refresh();
                };
                actions.append(remove);
            }
        }
        const panel = el("div", { className: "album-reviews", hidden: !opened.has(album.id) });
        toggle.onclick = () => {
            panel.hidden = !panel.hidden;
            panel.hidden ? opened.delete(album.id) : opened.add(album.id);
        };
        drawReviews(panel, album, reviews, people);
        return el("article", { className: "album" }, cover,
            el("div", { className: "album-info" },
                el("h3", { textContent: album.title }),
                el("p", { className: "muted", textContent: `${KINDS[album.kind]} · ${album.year ?? "année inconnue"} · ${average}` }),
                actions),
            panel);
    }

    function drawReviews(panel, album, reviews, people) {
        const mine = reviews.find(r => r.user_id === user);
        panel.innerHTML = user ? `<form class="review-form">
                <div class="rate" role="radiogroup" aria-label="Note">${[5, 4, 3, 2, 1].map(n =>
                    `<input type="radio" name="rating" id="a${album.id}-${n}" value="${n}" ${mine?.rating === n ? "checked" : ""} required><label for="a${album.id}-${n}" title="${n} / 5">★</label>`).join("")}</div>
                <textarea name="comment" maxlength="1000" rows="3" placeholder="Votre commentaire sur cet album">${esc(mine?.comment ?? "")}</textarea>
                <button class="theme-btn">${mine ? "Modifier mon avis" : "Publier"}</button>
                <p class="muted" role="status"></p>
            </form>` : "<p class='muted'>Connectez-vous pour noter et commenter.</p>";
        const list = el("ul", { className: "plain" });
        for (const r of reviews) {
            const item = el("li");
            item.innerHTML = `<div><a href="profil.html?id=${encodeURIComponent(r.user_id)}"><strong>${esc(people.get(r.user_id) || "Membre")}</strong></a><span class="stars">${stars(r.rating)}</span></div>${r.comment ? `<p>${esc(r.comment)}</p>` : ""}`;
            if (r.user_id !== user) item.append(reportButton("album_review", r.id, bandId));
            if (r.user_id === user || role) {
                const remove = el("button", { type: "button", className: "link-btn", textContent: "Supprimer" });
                remove.onclick = async () => {
                    if (!confirm("Supprimer cet avis ?")) return;
                    const { error } = await db.from("album_reviews").delete().eq("id", r.id);
                    if (error) return say(error.message);
                    refresh();
                };
                item.append(remove);
            }
            list.append(item);
        }
        panel.append(list);
        const review = panel.querySelector("form");
        if (review) review.onsubmit = async e => {
            e.preventDefault();
            const { error } = await db.from("album_reviews").upsert({ album_id: album.id, user_id: user,
                rating: Number(review.elements.rating.value), comment: review.elements.comment.value.trim() }, { onConflict: "album_id,user_id" });
            if (error) return review.querySelector("p").textContent = error.message;
            refresh();
        };
    }

    // pochette : le nom du fichier est son empreinte, une même image n'est envoyée qu'une fois
    async function sendCover(file) {
        const types = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
        if (!types[file.type] || file.size > 20 * 1024 * 1024) throw new Error("Pochette : JPG, PNG ou WebP de 20 Mo maximum.");
        const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
        const small = await compressImage(file);
        const path = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("") + "." + types[small.type];
        const sent = await bucket.upload(path, small, { contentType: small.type });
        if (sent.error && !/exists|duplicate/i.test(sent.error.message)) throw sent.error;
        return path;
    }

    form.onreset = () => { editing = null; document.getElementById("albumSave").textContent = "Ajouter l'album"; };
    form.onsubmit = async e => {
        e.preventDefault();
        const save = document.getElementById("albumSave");
        save.disabled = true;
        try {
            const row = { title: form.elements.title.value.trim(), year: form.elements.year.value ? Number(form.elements.year.value) : null, kind: form.elements.kind.value };
            const file = form.elements.cover.files[0];
            if (file) row.cover_path = await sendCover(file);
            const { error } = editing
                ? await db.from("albums").update(row).eq("id", editing)
                : await db.from("albums").insert({ ...row, band_id: bandId });
            if (error) throw error.code === "23505" ? new Error("Cet album est déjà dans la discographie.") : error;
            form.reset();
            say("");
            refresh();
        } catch (err) { say(err.message); }
        save.disabled = false;
    };

    // boutons de la fiche : à écouter, signaler, historique
    const tools = document.getElementById("bandTools");
    tools.append(listenButton(bandId), reportButton("band", bandId, bandId, "Signaler la fiche"),
        el("a", { className: "link-btn", href: `historique.html?id=${encodeURIComponent(bandId)}`, textContent: "Historique" }));
    if (user) {
        const button = el("button", { type: "button", className: "theme-btn", textContent: "Importer depuis MusicBrainz" });
        button.onclick = async () => {
            const { data } = await db.from("bands").select("name").eq("id", bandId).single();
            openImport(bandId, data.name, refresh);
        };
        box.before(button);
    }
    refresh();
})();
