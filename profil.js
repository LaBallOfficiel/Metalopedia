// Page profil : profil.html (le sien) ou profil.html?id=… (celui d'un autre membre)
(async () => {
    const $ = id => document.getElementById(id);
    const { data: { session } } = await db.auth.getSession();
    const me = session?.user.id;
    const id = new URLSearchParams(location.search).get("id") || me;
    const mine = !!me && id === me;
    const date = d => new Date(d).toLocaleDateString("fr-FR");
    const link = b => b ? `<a href="groupe.html?id=${encodeURIComponent(b.id)}">${esc(b.name)}</a>` : "Groupe supprimé";
    const fill = (el, rows, empty) => { $(el).innerHTML = rows.join("") || `<li class="muted">${empty}</li>`; };

    // à la connexion ou à la déconnexion, la page doit être relue
    db.auth.onAuthStateChange((event, s) => {
        if (event !== "INITIAL_SESSION" && s?.user.id !== me) setTimeout(() => location.reload(), 0);
    });

    if (!id) { $("pName").textContent = "Connectez-vous pour voir votre profil"; return; }

    let { data: profile, error } = await db.from("profiles").select("*").eq("id", id).maybeSingle();
    if (!profile && mine && !error) {
        await db.from("profiles").insert({ id });
        ({ data: profile } = await db.from("profiles").select("*").eq("id", id).maybeSingle());
    }
    if (!profile) { $("pName").textContent = error ? "Profil indisponible pour l'instant" : "Profil introuvable"; return; }

    const [{ data: fav }, { data: reviews }, { data: activity }] = await Promise.all([
        db.from("user_favorites").select("*").eq("user_id", id).maybeSingle(),
        db.from("band_reviews").select("rating,comment,updated_at,bands(id,name)").eq("user_id", id).order("updated_at", { ascending: false }).limit(200),
        db.from("activity").select("action,at,bands(id,name)").eq("user_id", id).order("at", { ascending: false }).limit(30)
    ]);

    $("pName").textContent = profile.username;
    $("pBio").textContent = profile.bio;
    paintAvatar($("pAvatar"), profile.avatar_url || (mine ? session.user.user_metadata?.avatar_url : ""), profile.username);
    document.title = `${profile.username} – Melalopedia`;
    drawSocials($("pSocials"), profile.socials);

    // abonnés et abonnements
    const count = column => db.from("follows").select("*", { count: "exact", head: true }).eq(column, id);
    let following = false;
    async function drawFollows() {
        const [followers, followed, link] = await Promise.all([
            count("followed"), count("follower"),
            me && !mine ? db.from("follows").select("followed").eq("follower", me).eq("followed", id).maybeSingle() : { data: null }
        ]);
        if (followers.error) return; // table absente : on n'affiche rien
        following = !!link.data;
        $("followCounts").hidden = false;
        $("nFollowers").textContent = followers.count;
        $("followersLabel").textContent = followers.count > 1 ? "abonnés" : "abonné";
        $("nFollowing").textContent = followed.count ?? 0;
        $("followingLabel").textContent = followed.count > 1 ? "abonnements" : "abonnement";
        $("followBtn").hidden = mine;
        $("followBtn").textContent = following ? "Abonné ✓" : "S'abonner";
        $("followBtn").title = following ? "Cliquer pour se désabonner" : "";
        $("followBtn").classList.toggle("following", following);
    }
    $("followBtn").onclick = async () => {
        if (!me) return $("authDialog").showModal();
        $("followBtn").disabled = true;
        const { error } = following
            ? await db.from("follows").delete().eq("follower", me).eq("followed", id)
            : await db.from("follows").insert({ follower: me, followed: id });
        if (error && error.code !== "23505") alert("Impossible pour l'instant : " + error.message);
        await drawFollows();
        $("followBtn").disabled = false;
    };
    drawFollows();

    // un visiteur ne reçoit rien si les favoris sont privés (règle de la base)
    const favBands = [], images = new Map();
    for (let i = 0; i < (fav?.band_ids.length || 0); i += 100) {
        const ids = fav.band_ids.slice(i, i + 100);
        const [found, media] = await Promise.all([
            db.from("bands").select("*").in("id", ids),
            db.from("band_media").select("band_id,kind,path").in("band_id", ids)
        ]);
        favBands.push(...(found.data || []));
        (media.data || []).forEach(m => { if (!images.has(m.band_id) || m.kind === "logo") images.set(m.band_id, m.path); });
    }
    favBands.sort((a, b) => a.name.localeCompare(b.name));

    // mêmes pochettes que sur l'accueil
    const card = b => {
        const path = images.get(b.id);
        const href = `groupe.html?id=${encodeURIComponent(b.id)}`;
        const cover = path ? `<img src="${esc(db.storage.from("band-media").getPublicUrl(path).data.publicUrl)}" alt="" loading="lazy">`
            : `<span class="thumb-name">${esc(b.name)}</span>`;
        return `<article class="card">
            <a class="thumb" href="${href}" aria-label="${esc(b.name)}">${cover}
                <span class="sleeve-foot"><span>${esc(b.year ?? "?")}${b.year_end ? "–" + esc(b.year_end) : ""}</span><span>${esc(b.origin.split(",").pop().trim())}</span></span>
            </a>
            <div class="meta"><div class="meta-text"><h3>${esc(b.name)}</h3><p>${esc(b.genres.join(" / "))}</p></div></div>
        </article>`;
    };
    const hidden = !mine && !fav;
    $("favState").textContent = mine ? (fav?.is_public ? "publics" : "privés") : "";
    $("pFavs").innerHTML = favBands.map(card).join("") || `<p class="muted">${hidden ? "Les favoris sont privés." : "Aucun favori."}</p>`;
    $("nFavs").textContent = hidden ? "🔒" : favBands.length;
    $("nReviews").textContent = reviews?.length ?? 0;
    $("nActivity").textContent = activity?.length ?? 0;

    // un clic affiche la rubrique, un second la referme
    const tabs = [...document.querySelectorAll("[data-tab]")];
    tabs.forEach(tab => tab.onclick = () => {
        const open = tab.getAttribute("aria-selected") !== "true";
        tabs.forEach(t => t.setAttribute("aria-selected", t === tab && open));
        document.querySelectorAll("[data-panel]").forEach(p => { p.hidden = !(open && p.dataset.panel === tab.dataset.tab); });
        $("tabHint").hidden = open;
    });

    fill("pReviews", (reviews || []).map(r => `<li><div>${link(r.bands)}<span class="stars">${"★".repeat(r.rating)}<span class="off">${"★".repeat(5 - r.rating)}</span></span></div>
        ${r.comment ? `<p>${esc(r.comment)}</p>` : ""}<small class="muted">${date(r.updated_at)}</small></li>`), "Aucun avis.");
    fill("pActivity", (activity || []).map(a => `<li><div><span>${esc(a.action)} : ${link(a.bands)}</span><small class="muted">${date(a.at)}</small></div></li>`), "Aucune modification.");

    if (!mine) return;
    const form = $("profileForm"), say = t => { $("pMsg").textContent = t; };
    $("wrappedLink").hidden = false;
    for (const [key, s] of Object.entries(SOCIALS)) {
        const label = document.createElement("label");
        const input = Object.assign(document.createElement("input"), { name: "social_" + key, maxLength: 220,
            placeholder: key === "website" ? "https://…" : key === "discord" ? "pseudo ou discord.gg/…" : "pseudo ou lien" });
        label.append(s.label, input);
        $("socialFields").append(label);
    }
    // retour d'une liaison refusée (ex : ce Google a déjà son propre compte)
    const failed = new URLSearchParams(location.hash.slice(1) || location.search).get("error_description");
    $("editBtn").hidden = false;
    $("editBtn").onclick = () => {
        form.hidden = false;
        $("editBtn").hidden = true;
        form.elements.username.value = profile.username;
        form.elements.bio.value = profile.bio;
        form.elements.public.checked = !!fav?.is_public;
        for (const key in SOCIALS) form.elements["social_" + key].value = profile.socials?.[key] || "";
        $("identities").hidden = false;
        drawIdentities($("identities"));
    };
    $("cancelBtn").onclick = () => { form.hidden = true; $("identities").hidden = true; $("editBtn").hidden = false; };
    if (failed) {
        $("editBtn").click();
        say("Liaison impossible : " + failed);
    }

    // recadre la photo en carré de 256 px avant l'envoi
    async function square(file) {
        const img = await createImageBitmap(file);
        const side = Math.min(img.width, img.height);
        const canvas = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
        canvas.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
        return new Promise(done => canvas.toBlob(done, "image/jpeg", .85));
    }

    form.onsubmit = async e => {
        e.preventDefault();
        const button = form.querySelector("button");
        button.disabled = true;
        say("Enregistrement…");
        try {
            const row = { username: form.elements.username.value.trim(), bio: form.elements.bio.value.trim(), socials: {} };
            for (const key in SOCIALS) {
                const value = socialValue(key, form.elements["social_" + key].value);
                if (value) row.socials[key] = value;
            }
            const file = form.elements.avatar.files[0];
            let oldFiles = [];
            if (file) {
                const bucket = db.storage.from("avatars");
                oldFiles = ((await bucket.list(id)).data || []).map(f => `${id}/${f.name}`);
                const path = `${id}/${Date.now()}.jpg`;
                const up = await bucket.upload(path, await square(file), { contentType: "image/jpeg" });
                if (up.error) throw up.error;
                row.avatar_url = bucket.getPublicUrl(path).data.publicUrl;
            }
            const saved = await db.from("profiles").update(row).eq("id", id);
            if (saved.error) throw saved.error.code === "23505" ? new Error("Ce pseudo est déjà pris.") : saved.error;
            const pub = await db.from("user_favorites").upsert({ user_id: id, is_public: form.elements.public.checked });
            if (pub.error) throw pub.error;
            if (oldFiles.length) await db.storage.from("avatars").remove(oldFiles);
            location.reload();
        } catch (err) {
            button.disabled = false;
            say(err.message);
        }
    };
})();
