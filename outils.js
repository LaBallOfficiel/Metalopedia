// Outils communs : rôle du membre, signalement d'un contenu, liste « À écouter »
(() => {
    const me = async () => (await db.auth.getSession()).data.session?.user.id;
    const login = () => document.getElementById("authDialog").showModal();

    window.myRole = async () => {
        const id = await me();
        if (!id) return null;
        const { data } = await db.from("staff").select("role").eq("user_id", id).maybeSingle();
        return data?.role || null;
    };

    // ---------- Signalement ----------
    window.reportContent = async (kind, targetId, bandId) => {
        if (!await me()) return login();
        let dialog = document.getElementById("reportDialog");
        if (!dialog) {
            document.body.insertAdjacentHTML("beforeend", `<dialog id="reportDialog">
                <h2>Signaler</h2>
                <form class="review-form">
                    <label>Quel est le problème ?<textarea name="reason" rows="4" minlength="3" maxlength="500" required></textarea></label>
                    <div class="row"><button class="theme-btn">Envoyer</button><button type="button" class="theme-btn" data-cancel>Annuler</button></div>
                    <p class="muted" role="status"></p>
                </form></dialog>`);
            dialog = document.getElementById("reportDialog");
            dialog.querySelector("[data-cancel]").onclick = () => dialog.close();
        }
        const form = dialog.querySelector("form"), msg = form.querySelector("p");
        form.reset();
        msg.textContent = "";
        form.querySelector("button").disabled = false;
        form.onsubmit = async e => {
            e.preventDefault();
            form.querySelector("button").disabled = true;
            const { error } = await db.from("reports").insert({ kind, target_id: targetId, band_id: bandId, reason: form.elements.reason.value.trim() });
            if (error && error.code !== "23505") {
                form.querySelector("button").disabled = false;
                return msg.textContent = error.message;
            }
            msg.textContent = error ? "Vous avez déjà signalé ce contenu." : "Merci, la modération va regarder.";
            setTimeout(() => dialog.close(), 1400);
        };
        dialog.showModal();
    };
    window.reportButton = (kind, targetId, bandId, label = "Signaler") => Object.assign(document.createElement("button"),
        { type: "button", className: "link-btn", textContent: label, onclick: () => reportContent(kind, targetId, bandId) });

    // ---------- À écouter ----------
    let cache = null; // entrées de la liste du membre connecté
    const entries = () => cache ||= (async () => {
        const id = await me();
        if (!id) return [];
        const { data } = await db.from("listen_list").select("id,band_id,album_id").eq("user_id", id);
        return data || [];
    })();
    db.auth.onAuthStateChange(event => { if (event === "SIGNED_IN" || event === "SIGNED_OUT") cache = null; });

    window.listenButton = (bandId, albumId = null) => {
        const button = Object.assign(document.createElement("button"), { type: "button", className: "theme-btn listen-btn", textContent: "+ À écouter" });
        const find = list => list.find(x => x.band_id === bandId && (x.album_id || null) === albumId);
        const draw = on => {
            button.textContent = on ? "✓ Dans « À écouter »" : "+ À écouter";
            button.classList.toggle("active", on);
        };
        entries().then(list => draw(!!find(list)));
        button.onclick = async () => {
            if (!await me()) return login();
            button.disabled = true;
            const list = await entries(), found = find(list);
            const { error } = found
                ? await db.from("listen_list").delete().eq("id", found.id)
                : await db.from("listen_list").insert({ band_id: bandId, album_id: albumId });
            button.disabled = false;
            if (error && error.code !== "23505") return alert("Impossible pour l'instant : " + error.message);
            cache = null;
            draw(!found);
        };
        return button;
    };

    // ---------- Pochettes ----------
    // image envoyée par un membre, sinon celle de Cover Art Archive quand l'album vient de MusicBrainz
    window.albumCover = a => a.cover_path ? db.storage.from("band-media").getPublicUrl(a.cover_path).data.publicUrl
        : a.mbid ? `https://coverartarchive.org/release-group/${a.mbid}/front-250` : null;
    // pochette introuvable : on affiche le titre à la place
    document.addEventListener("error", e => {
        const img = e.target;
        if (img.tagName !== "IMG" || img.dataset.cover === undefined) return;
        img.replaceWith(Object.assign(document.createElement("span"), { className: img.dataset.fallback || "thumb-name", textContent: img.dataset.cover }));
    }, true);

    // ---------- Compression avant envoi ----------
    // 1600 px au plus, en WebP ; on garde l'original s'il est déjà plus léger
    window.compressImage = async file => {
        const image = await createImageBitmap(file);
        const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
        const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(done => canvas.toBlob(done, "image/webp", .85));
        return blob && blob.type === "image/webp" && blob.size < file.size ? blob : file;
    };
})();
