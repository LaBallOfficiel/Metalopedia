// Fil de la barre latérale : derniers avis et modifications des membres suivis
(() => {
    const box = document.getElementById("feed"), list = document.getElementById("feedList");
    if (!box) return;
    let run = 0;

    const say = text => { list.innerHTML = `<li class="muted">${text}</li>`; };
    const day = d => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const band = b => b ? `<a href="groupe.html?id=${encodeURIComponent(b.id)}">${esc(b.name)}</a>` : "un groupe supprimé";

    async function load(me) {
        const current = ++run;
        box.hidden = !me;
        if (!me) return list.replaceChildren();

        const follows = await db.from("follows").select("followed").eq("follower", me).order("created_at", { ascending: false }).limit(200);
        if (current !== run) return;
        if (follows.error) return say("Fil indisponible pour l'instant.");
        const ids = follows.data.map(f => f.followed);
        if (!ids.length) return say("Abonnez-vous à des membres : cliquez sur leur pseudo dans les avis d'un groupe.");

        const [people, reviews, activity] = await Promise.all([
            db.from("profiles").select("id,username,avatar_url").in("id", ids),
            db.from("band_reviews").select("user_id,rating,comment,updated_at,bands(id,name)").in("user_id", ids).order("updated_at", { ascending: false }).limit(15),
            db.from("activity").select("user_id,action,at,bands(id,name)").in("user_id", ids).order("at", { ascending: false }).limit(15)
        ]);
        if (current !== run) return;
        const who = new Map((people.data || []).map(p => [p.id, p]));
        const items = [
            ...(reviews.data || []).map(r => ({ user: r.user_id, at: r.updated_at,
                html: `${band(r.bands)} <span class="stars" aria-label="${r.rating} sur 5">${"★".repeat(r.rating)}</span>${r.comment ? `<q>${esc(r.comment)}</q>` : ""}` })),
            ...(activity.data || []).map(a => ({ user: a.user_id, at: a.at, html: `${esc(a.action)} : ${band(a.bands)}` }))
        ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 15);
        if (!items.length) return say("Rien de nouveau pour l'instant.");

        list.innerHTML = items.map(i => `<li>
            <a class="who" href="profil.html?id=${encodeURIComponent(i.user)}"><span class="avatar small" data-user="${esc(i.user)}"></span><strong>${esc(who.get(i.user)?.username || "Membre")}</strong></a>
            <p>${i.html}</p><small class="muted">${day(i.at)}</small></li>`).join("");
        list.querySelectorAll("[data-user]").forEach(el => {
            const p = who.get(el.dataset.user);
            paintAvatar(el, p?.avatar_url, p?.username);
        });
    }
    db.auth.onAuthStateChange((event, session) => {
        if (event !== "TOKEN_REFRESHED") setTimeout(() => load(session?.user.id), 0);
    });
})();
