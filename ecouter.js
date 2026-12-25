// Liste « À écouter » (privée)
(async () => {
    const list = document.getElementById("listen");
    const user = (await db.auth.getSession()).data.session?.user.id;
    db.auth.onAuthStateChange((event, s) => { if (event !== "INITIAL_SESSION" && s?.user.id !== user) setTimeout(() => location.reload(), 0); });
    if (!user) return list.innerHTML = "<li class='muted'>Connectez-vous pour retrouver votre liste.</li>";

    const { data, error } = await db.from("listen_list").select("id,band_id,bands(id,name,genres),albums(title,year)").eq("user_id", user).order("added_at", { ascending: false });
    const empty = () => { list.innerHTML = "<li class='muted'>Votre liste est vide. Ajoutez un groupe ou un album avec « + À écouter ».</li>"; };
    if (error) return list.innerHTML = "<li class='muted'>Liste indisponible pour l'instant.</li>";
    if (!data.length) return empty();
    for (const x of data) {
        const item = document.createElement("li");
        item.innerHTML = `<div><span><a href="groupe.html?id=${encodeURIComponent(x.band_id)}"><strong>${esc(x.bands?.name)}</strong></a>${x.albums ? ` · ${esc(x.albums.title)}${x.albums.year ? ` (${esc(x.albums.year)})` : ""}` : ""}</span></div><p class="muted">${x.albums ? "Album" : "Groupe"} · ${esc(x.bands?.genres.join(" / "))}</p>`;
        const done = Object.assign(document.createElement("button"), { type: "button", className: "theme-btn", textContent: "Écouté ✓, retirer" });
        done.onclick = async () => {
            const res = await db.from("listen_list").delete().eq("id", x.id);
            if (res.error) return alert(res.error.message);
            item.remove();
            if (!list.children.length) empty();
        };
        item.append(done);
        list.append(item);
    }
})();
