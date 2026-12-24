// Wrapped : le bilan de l'année, disponible à partir du 1er décembre
(async () => {
    const $ = id => document.getElementById(id);
    const stop = text => { $("wMsg").textContent = text; };
    const now = new Date();
    const year = now.getMonth() === 11 ? now.getFullYear() : now.getFullYear() - 1;
    if (year < 2026) return stop("Votre premier Wrapped arrive le 1er décembre.");
    // première édition : toute l'année 2026 ; ensuite du 1er décembre au 30 novembre
    const from = year === 2026 ? new Date(2026, 0, 1) : new Date(year - 1, 11, 1);
    const to = year === 2026 ? new Date(2027, 0, 1) : new Date(year, 11, 1);
    $("wTitle").textContent = `Votre Wrapped ${year}`;
    $("wPeriod").textContent = `Du ${from.toLocaleDateString("fr-FR")} au ${new Date(to - 1).toLocaleDateString("fr-FR")}`;

    const { data: { session } } = await db.auth.getSession();
    db.auth.onAuthStateChange((event, s) => {
        if (event !== "INITIAL_SESSION" && s?.user.id !== session?.user.id) setTimeout(() => location.reload(), 0);
    });
    if (!session) return stop("Connectez-vous pour voir votre Wrapped.");
    const me = session.user.id;

    async function all(query) {
        const rows = [];
        for (let i = 0; ; i += 1000) {
            const { data, error } = await query().range(i, i + 999);
            if (error) throw error;
            rows.push(...data);
            if (data.length < 1000) return rows;
        }
    }
    let reviews, activity, profile, fav, rank = {}, bands = new Map();
    try {
        const band = "bands(id,name,genres,origin,year)";
        [reviews, activity] = await Promise.all([
            all(() => db.from("band_reviews").select(`rating,comment,updated_at,${band}`).eq("user_id", me).gte("updated_at", from.toISOString()).lt("updated_at", to.toISOString()).order("updated_at")),
            all(() => db.from("activity").select(`action,at,${band}`).eq("user_id", me).gte("at", from.toISOString()).lt("at", to.toISOString()).order("at"))
        ]);
        [profile, fav] = (await Promise.all([
            db.from("profiles").select("username").eq("id", me).maybeSingle(),
            db.from("user_favorites").select("band_ids").eq("user_id", me).maybeSingle()
        ])).map(r => r.data);
        rank = (await db.rpc("wrapped_rank", { p_from: from.toISOString(), p_to: to.toISOString() })).data || {};
        const ids = fav?.band_ids || [];
        for (let i = 0; i < ids.length; i += 100)
            (await all(() => db.from("bands").select("id,name,genres,origin,year").in("id", ids.slice(i, i + 100)).order("id"))).forEach(b => bands.set(b.id, b));
    } catch (err) {
        return stop("Wrapped indisponible : " + err.message);
    }
    // les groupes notés, modifiés ou en favoris font le profil musical
    [...reviews, ...activity].forEach(r => { if (r.bands) bands.set(r.bands.id, r.bands); });

    const count = values => {
        const map = new Map();
        values.filter(Boolean).forEach(v => map.set(v, (map.get(v) || 0) + 1));
        return [...map].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
    };
    const fr = n => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
    const action = (...names) => activity.filter(a => names.includes(a.action)).length;
    const listened = [...bands.values()];
    const genres = count(listened.flatMap(b => b.genres));
    const countries = count(listened.map(b => b.origin.split(",").pop().trim()));
    const decades = count(listened.map(b => b.year && `${Math.floor(b.year / 10) * 10}`));
    const dates = [...reviews.map(r => r.updated_at), ...activity.map(a => a.at)].map(d => new Date(d));
    const months = count(dates.map(d => d.toLocaleDateString("fr-FR", { month: "long" })));
    const days = new Set(dates.map(d => d.toDateString())).size;
    const average = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;
    const comments = reviews.filter(r => r.comment.trim());
    const words = comments.reduce((n, r) => n + r.comment.trim().split(/\s+/).length, 0);
    const top = [...reviews].filter(r => r.bands).sort((a, b) => b.rating - a.rating).slice(0, 5);
    const worked = count(activity.map(a => a.bands?.name))[0];
    const added = action("Groupe ajouté"), edited = action("Fiche modifiée");
    const images = action("Image ajoutée"), links = action("Lien ajouté", "Lien modifié"), members = action("Membre ajouté", "Membre modifié");
    let doors = 0;
    try { doors = (JSON.parse(localStorage.getItem("avent2-" + year)) || []).length; } catch (e) {}

    if (!reviews.length && !activity.length && !listened.length)
        return stop("Rien à raconter pour cette période. Notez un groupe ou ajoutez des favoris, puis revenez.");

    // surnom selon ce que le membre a le plus fait
    const scores = [
        ["L'Archiviste", (added * 3 + edited + images + links + members), "Vous faites grandir le répertoire."],
        ["Le Critique", reviews.length * 2, "Votre avis compte, et vous le donnez."],
        ["Le Collectionneur", (fav?.band_ids.length || 0) / 3, "Vos favoris débordent."],
        ["L'Explorateur", genres.length / 2, "Aucun sous-genre ne vous fait peur."]
    ].sort((a, b) => b[1] - a[1]);
    const [title, , tagline] = scores[0];

    const tile = (value, label, extra = "") => `<div class="tile ${extra}"><strong>${esc(value)}</strong><span>${esc(label)}</span></div>`;
    const bars = (heading, rows) => !rows.length ? "" : `<section class="bars"><h2>${esc(heading)}</h2>${rows.map(([name, n]) =>
        `<div><span>${esc(name)}</span><i style="width:${Math.round(n / Math.max(...rows.map(r => r[1]), 1) * 100)}%"></i><b>${n}</b></div>`).join("")}</section>`;

    $("wMsg").textContent = "";
    $("wBody").innerHTML = `
        <div class="tile hero"><span>Votre profil métalleux</span><strong>${esc(title)}</strong><span>${esc(tagline)}</span></div>
        <div class="tiles">
            ${tile(reviews.length, "groupes notés")}
            ${tile(average === null ? "–" : fr(average) + " / 5", "note moyenne mise")}
            ${tile(comments.length, "commentaires écrits")}
            ${tile(words, "mots écrits")}
            ${tile(added, "groupes ajoutés")}
            ${tile(edited, "fiches modifiées")}
            ${tile(images, "images ajoutées")}
            ${tile(links + members, "liens et membres complétés")}
            ${tile(fav?.band_ids.length || 0, "favoris aujourd'hui")}
            ${tile(genres.length, "genres explorés")}
            ${tile(countries.length, "pays visités")}
            ${tile(days, "jours actifs")}
            ${months.length ? tile(months[0][0], "votre mois le plus actif") : ""}
            ${decades.length ? tile("Années " + decades[0][0], "votre décennie préférée") : ""}
            ${worked ? tile(worked[0], "le groupe que vous avez le plus complété") : ""}
            ${doors ? tile(doors, "cases de l'Avent ouvertes") : ""}
            ${rank.rank ? tile(`n° ${rank.rank}`, `des contributeurs, sur ${rank.contributors}`) : ""}
            ${average !== null && rank.community_avg ? tile((average >= rank.community_avg ? "+" : "−") + fr(Math.abs(average - rank.community_avg)), "d'écart avec la note moyenne du site") : ""}
        </div>
        ${bars("Vos genres", genres.slice(0, 5))}
        ${bars("Vos pays", countries.slice(0, 5))}
        ${reviews.length ? bars("Vos notes", [5, 4, 3, 2, 1].map(n => [n + " ★", reviews.filter(r => r.rating === n).length])) : ""}
        ${top.length ? `<section><h2>Vos mieux notés</h2><ol class="plain">${top.map(r => `<li><div><a href="groupe.html?id=${encodeURIComponent(r.bands.id)}">${esc(r.bands.name)}</a><span class="stars">${"★".repeat(r.rating)}</span></div></li>`).join("")}</ol></section>` : ""}`;

    // ---------- Image à partager ----------
    async function picture() {
        const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 });
        const c = canvas.getContext("2d");
        const css = v => getComputedStyle(document.body).getPropertyValue(v).trim();
        await Promise.all([document.fonts.load('700 100px "Grenze Gotisch"'), document.fonts.load('400 40px "Archivo"')]).catch(() => {});
        c.fillStyle = css("--bg"); c.fillRect(0, 0, 1080, 1920);
        c.strokeStyle = css("--line"); c.lineWidth = 2;
        for (let r = 60; r < 760; r += 12) { c.beginPath(); c.arc(1080, 260, r, 0, Math.PI * 2); c.stroke(); }
        c.fillStyle = css("--accent"); c.fillRect(80, 100, 120, 12);

        const text = (value, x, y, size, color, gothic, max = 920) => {
            c.fillStyle = css(color);
            const font = s => `${gothic ? 700 : 400} ${s}px "${gothic ? "Grenze Gotisch" : "Archivo"}", serif`;
            c.font = font(size);
            while (c.measureText(value).width > max && size > 24) c.font = font(size -= 4);
            c.fillText(value, x, y);
        };
        text("Melalopedia", 80, 210, 80, "--text", true);
        text(`Wrapped ${year}`, 80, 340, 130, "--text", true);
        text(profile?.username || "", 80, 420, 48, "--muted");
        text(title, 80, 580, 120, "--accent", true);

        [[reviews.length, "groupes notés"], [average === null ? "–" : fr(average) + " / 5", "note moyenne"],
         [added, "groupes ajoutés"], [edited + images + links + members, "modifications"],
         [fav?.band_ids.length || 0, "favoris"], [genres.length, "genres explorés"]].forEach(([value, label], i) => {
            const x = 80 + (i % 2) * 480, y = 760 + Math.floor(i / 2) * 210;
            text(String(value), x, y, 110, "--text", true, 420);
            text(label, x, y + 52, 36, "--muted", false, 420);
        });
        text("Mes genres", 80, 1450, 40, "--accent");
        genres.slice(0, 3).forEach(([name], i) => text(`${i + 1}. ${name}`, 80, 1535 + i * 80, 58, "--text", true));
        text(location.host + location.pathname.replace(/[^/]*$/, ""), 80, 1850, 32, "--muted");
        return new Promise(done => canvas.toBlob(done, "image/png"));
    }

    // préparée d'avance : le partage doit suivre immédiatement le clic
    let file = null;
    picture().then(blob => {
        file = new File([blob], `melalopedia-wrapped-${year}.png`, { type: "image/png" });
        $("shareBtn").hidden = false;
    });
    $("shareBtn").onclick = async () => {
        if (navigator.canShare?.({ files: [file] })) {
            try { await navigator.share({ files: [file], title: `Mon Wrapped Melalopedia ${year}` }); return; }
            catch (err) { if (err.name === "AbortError") return; }
        }
        const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
})();
