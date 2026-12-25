// Notes et commentaires d'un groupe (la censure est faite par la base)
async function showReviews(bandId, box) {
    delete box.dataset.album;
    box.innerHTML = "<h3>Avis</h3><p class='muted'>Chargement…</p>";
    const [{ data, error }, { data: auth }] = await Promise.all([
        db.from("band_reviews").select("id,user_id,author,rating,comment,updated_at")
            .eq("band_id", bandId).order("updated_at", { ascending: false }).limit(200),
        db.auth.getSession()
    ]);
    if (box.dataset.album) return; // une sortie a été choisie entre-temps
    if (error) { box.innerHTML = "<h3>Avis</h3><p class='muted'>Les avis sont indisponibles pour l'instant.</p>"; return; }

    const me = auth.session?.user.id;
    // photo et pseudo actuels des auteurs
    const ids = data.map(r => r.user_id);
    const people = new Map();
    if (ids.length) {
        const res = await db.from("profiles").select("id,username,avatar_url").in("id", ids);
        (res.data || []).forEach(p => people.set(p.id, p));
    }
    if (box.dataset.album) return;
    const mine = data.find(r => r.user_id === me);
    const stars = n => "★".repeat(n) + `<span class="off">${"★".repeat(5 - n)}</span>`;
    const average = data.length ? (data.reduce((s, r) => s + r.rating, 0) / data.length).toFixed(1).replace(".", ",") : null;

    box.innerHTML = `
        <h3>Avis ${average ? `<span class="average">${average} / 5 · ${data.length}</span>` : ""}</h3>
        ${me ? `
        <form class="review-form">
            <div class="rate" role="radiogroup" aria-label="Note">
                ${[5, 4, 3, 2, 1].map(n => `<input type="radio" name="rating" id="rate${n}" value="${n}" ${mine?.rating === n ? "checked" : ""} required><label for="rate${n}" title="${n} / 5">★</label>`).join("")}
            </div>
            <textarea name="comment" maxlength="1000" rows="3" placeholder="Votre commentaire">${esc(mine?.comment ?? "")}</textarea>
            <div class="row">
                <button class="theme-btn">${mine ? "Modifier mon avis" : "Publier"}</button>
                ${mine ? '<button type="button" class="theme-btn delete-review">Supprimer</button>' : ""}
            </div>
            <p class="muted review-msg" role="status"></p>
        </form>` : "<p class='muted'>Connectez-vous pour noter et commenter.</p>"}
        <ul>${data.map(r => `
            <li>
                <div><a class="who" href="profil.html?id=${encodeURIComponent(r.user_id)}"><span class="avatar small" data-user="${esc(r.user_id)}"></span><strong>${esc(people.get(r.user_id)?.username || r.author)}</strong></a><span class="stars" aria-label="${r.rating} sur 5">${stars(r.rating)}</span></div>
                ${r.comment ? `<p>${esc(r.comment)}</p>` : ""}
                <small class="muted">${new Date(r.updated_at).toLocaleDateString("fr-FR")}</small>
            </li>`).join("") || "<li class='muted'>Aucun avis pour l'instant.</li>"}</ul>`;

    box.querySelectorAll("[data-user]").forEach(el => {
        const p = people.get(el.dataset.user);
        paintAvatar(el, p?.avatar_url, p?.username);
    });

    // signaler l'avis d'un autre, ou le retirer quand on est modérateur
    const role = await myRole();
    if (box.dataset.album) return;
    box.querySelectorAll("ul li").forEach((item, i) => {
        const r = data[i];
        if (!r || r.user_id === me) return;
        item.append(reportButton("review", r.id, bandId));
        if (role) item.append(Object.assign(document.createElement("button"), { type: "button", className: "link-btn", textContent: "Supprimer (modération)",
            onclick: async () => {
                if (!confirm("Supprimer cet avis ?")) return;
                const { error } = await db.from("band_reviews").delete().eq("id", r.id);
                if (error) return alert(error.message);
                showReviews(bandId, box);
            } }));
    });

    const form = box.querySelector("form");
    if (!form) return;
    const say = t => { form.querySelector(".review-msg").textContent = t; };

    form.onsubmit = async e => {
        e.preventDefault();
        const button = form.querySelector("button");
        button.disabled = true;
        const { error } = await db.from("band_reviews").upsert({
            band_id: bandId,
            user_id: me,
            rating: Number(form.elements.rating.value),
            comment: form.elements.comment.value.trim()
        }, { onConflict: "band_id,user_id" });
        button.disabled = false;
        if (error) return say(error.message);
        showReviews(bandId, box);
    };
    const del = form.querySelector(".delete-review");
    if (del) del.onclick = async () => {
        if (!confirm("Supprimer votre avis ?")) return;
        const { error } = await db.from("band_reviews").delete().eq("id", mine.id);
        if (error) return say(error.message);
        showReviews(bandId, box);
    };
}
