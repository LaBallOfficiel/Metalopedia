// Page détail d'un groupe : liens, historique des membres, logos et photos
(async () => {
    const $ = id => document.getElementById(id);
    const bandId = new URLSearchParams(location.search).get("id");
    const bucket = db.storage.from("band-media");
    let user = null, editingMember = null;

    const el = (tag, props = {}, ...children) => {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children);
        return node;
    };
    const say = text => { $("msg").textContent = text; };
    const button = (text, onclick, extra = "") => el("button", { type: "button", className: `theme-btn ${extra}`, textContent: text, onclick });

    async function remove(table, id) {
        if (!confirm("Supprimer cet élément ?")) return false;
        const { error } = await db.from(table).delete().eq("id", id);
        if (error) { alert(error.message); return false; }
        await refresh();
        return true;
    }

    async function refresh() {
        const [links, history, media] = await Promise.all([
            db.from("band_links").select("*").eq("band_id", bandId).order("label"),
            db.from("band_member_history").select("*").eq("band_id", bandId).order("position"),
            db.from("band_media").select("*").eq("band_id", bandId).order("created_at")
        ]);
        const failed = links.error || history.error || media.error;
        if (failed) return say(failed.message);

        for (const kind of ["streaming", "reference"]) {
            $(kind).replaceChildren(...links.data.filter(l => l.kind === kind).map(l => {
                const wrap = el("span", {}, el("a", { href: l.url, target: "_blank", rel: "noopener", className: "streaming-link", textContent: l.label }));
                if (user) wrap.append(button("✕", () => remove("band_links", l.id), "edit-only"));
                return wrap;
            }));
        }

        $("history").replaceChildren(...history.data.map(m => {
            const row = el("tr", {},
                el("td", {}, el("strong", { textContent: m.name })),
                el("td", { textContent: m.role }),
                el("td", { textContent: m.periods, className: m.periods.includes("présent") ? "member-current" : "" }));
            if (user) row.append(el("td", { className: "edit-only" },
                button("✎", () => {
                    editingMember = m.id;
                    $("mName").value = m.name;
                    $("mRole").value = m.role;
                    $("mPeriods").value = m.periods;
                    $("mSave").textContent = "Enregistrer";
                }),
                button("✕", () => remove("band_member_history", m.id))));
            return row;
        }));

        for (const kind of ["logo", "photo"]) {
            $(kind).replaceChildren(...media.data.filter(f => f.kind === kind).map(f => {
                const url = bucket.getPublicUrl(f.path).data.publicUrl;
                const item = el("div", { className: "gallery-item" + (kind === "logo" ? " logo-item" : "") },
                    el("img", { src: url, alt: f.caption || kind, loading: "lazy" }),
                    el("div", { className: "gallery-caption", textContent: f.caption }),
                    el("a", { href: url + "?download=", className: "download-btn", textContent: "Télécharger" }));
                if (user && f.uploaded_by === user.id) item.append(button("Supprimer", async () => {
                    if (await remove("band_media", f.id)) await bucket.remove([f.path]);
                }, "edit-only"));
                return item;
            }));
        }

        // en lecture, une rubrique vide n'est pas affichée
        document.querySelectorAll("[data-part]").forEach(part =>
            part.classList.toggle("empty", !$(part.dataset.part).children.length));
    }

    $("editToggle").onclick = () => {
        const on = document.querySelector(".detail-page").classList.toggle("editing");
        $("editToggle").textContent = on ? "Terminer" : "Modifier";
        $("editToggle").setAttribute("aria-pressed", on);
        $("memberForm").reset();
        say("");
    };

    // ---------- Liens et membres ----------
    $("linkForm").onsubmit = async e => {
        e.preventDefault();
        const { error } = await db.from("band_links").insert({
            band_id: bandId, kind: $("lKind").value,
            label: $("lLabel").value.trim(), url: $("lUrl").value.trim()
        });
        if (error) return say(error.code === "23505" ? "Ce lien est déjà présent." : error.message);
        e.target.reset();
        say("");
        refresh();
    };

    $("memberForm").onreset = () => { editingMember = null; $("mSave").textContent = "Ajouter le membre"; };
    $("memberForm").onsubmit = async e => {
        e.preventDefault();
        const row = { name: $("mName").value.trim(), role: $("mRole").value.trim(), periods: $("mPeriods").value.trim() };
        const table = db.from("band_member_history");
        const { error } = editingMember
            ? await table.update(row).eq("id", editingMember)
            : await table.insert({ ...row, band_id: bandId, position: $("history").children.length });
        if (error) return say(error.code === "23505" ? "Ce membre est déjà dans l'historique." : error.message);
        e.target.reset();
        say("");
        refresh();
    };

    // ---------- Images ----------
    async function sha256(file) {
        const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
        return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
    }

    // Empreinte visuelle (dHash) : reste proche si l'image est redimensionnée ou recompressée
    async function dhash(file) {
        const image = await createImageBitmap(file);
        const canvas = el("canvas", { width: 9, height: 8 });
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#808080"; // fond gris pour les logos transparents
        ctx.fillRect(0, 0, 9, 8);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, 9, 8);
        const px = ctx.getImageData(0, 0, 9, 8).data;
        const grey = i => px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114;
        let bits = "";
        for (let y = 0; y < 8; y++)
            for (let x = 0; x < 8; x++) bits += grey(y * 9 + x) > grey(y * 9 + x + 1) ? "1" : "0";
        return bits;
    }

    const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
    async function upload(file, kind) {
        if (!EXTENSIONS[file.type]) throw new Error("format non accepté (JPG, PNG ou WebP)");
        if (file.size > 20 * 1024 * 1024) throw new Error("image de plus de 20 Mo");
        const hash = await sha256(file);
        const found = await db.from("band_media").select("id").eq("sha256", hash);
        if (found.error) throw found.error;
        if (found.data.length) throw new Error("cette image est déjà publiée");

        const small = await compressImage(file);
        if (small.size > 5 * 1024 * 1024) throw new Error("image encore trop lourde après compression");
        const path = `${hash}.${EXTENSIONS[small.type]}`;
        const sent = await bucket.upload(path, small, { contentType: small.type });
        // un fichier resté d'un envoi interrompu a le même contenu : on le réutilise
        if (sent.error && !/exists|duplicate/i.test(sent.error.message)) throw sent.error;

        const { error } = await db.from("band_media")
            .insert({ band_id: bandId, kind, sha256: hash, phash: await dhash(file), path });
        if (error) {
            if (!sent.error) await bucket.remove([path]);
            throw error;
        }
    }

    document.querySelectorAll("input[type=file][data-kind]").forEach(input => input.onchange = async () => {
        const files = [...input.files];
        input.value = "";
        const errors = [];
        for (const [i, file] of files.entries()) {
            say(`Envoi ${i + 1} / ${files.length}…`);
            try { await upload(file, input.dataset.kind); }
            catch (err) { errors.push(`${file.name} : ${err.message}`); }
        }
        say(`${files.length - errors.length} image(s) ajoutée(s). ${errors.join(" — ")}`);
        refresh();
    });

    // ---------- Chargement ----------
    const { data: band, error } = await db.from("bands").select("*").eq("id", bandId).single();
    if (error) { $("name").textContent = "Groupe introuvable"; return; }

    document.title = `${band.name} – Melalopedia`;
    $("editInfos").dataset.id = band.id;
    $("name").textContent = band.name;
    $("infos").replaceChildren(...[
        ["Origine", band.origin],
        ["Période d'activité", `${band.year ?? "?"} – ${band.year_end ?? "Aujourd'hui"}`],
        ["Genre(s)", band.genres.join(", ")],
        ["Statut", band.year_end ? "Séparé" : "Actif"],
        ["Membres actuels", band.members.join(", ")],
        ["Anecdote", band.anecdote]
    ].map(([label, value]) => el("p", {}, el("strong", { textContent: label + " : " }), value)));

    user = (await db.auth.getSession()).data.session?.user ?? null;
    document.documentElement.classList.toggle("connected", !!user);
    $("hint").hidden = !!user;
    await refresh();
})();
