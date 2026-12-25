// Menu de compte, thèmes et fenêtres communes à toutes les pages
(() => {
    const $ = id => document.getElementById(id);
    const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    const ICONS = {
        user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20c0-4 4-6 8-6s8 2 8 6",
        add: "M12 5v14M5 12h14",
        imp: "M12 4v11m0 0-4-4m4 4 4-4M5 20h14",
        out: "M14 4h5v16h-5M4 12h11m0 0-4-4m4 4-4 4",
        look: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z",
        gift: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C10 3 6 4 8 7M12 7c2-4 6-3 4 0",
        ear: "M4 14v-2a8 8 0 0 1 16 0v2M4 14h4v6H4zM16 14h4v6h-4z",
        map: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z",
        shield: "M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6Z",
        next: "m9 6 6 6-6 6", back: "m15 6-6 6 6 6"
    };
    const themes = [["event", "themeEvent", window.EVENT ? "Thème du moment : " + window.EVENT.name : ""], ["dark", "themeDark", "Sombre"], ["light", "themeLight", "Clair"], ["color", "themeColor", "Coloré"],
        ["ocean", "themeOcean", "Bleu océan"], ["violet", "themeViolet", "Violet"],
        ["noel", "themeNoel", "Noël"]];

    document.querySelector(".members-bar").innerHTML = `
        <button id="loginBtn" class="theme-btn">Se connecter</button>
        <button id="accountBtn" class="avatar" aria-label="Menu du compte" aria-haspopup="true" aria-expanded="false">⋮</button>
        <div id="accountMenu" class="menu" hidden>
            <div data-view="main">
                <div class="menu-head member-only"><span class="avatar" id="menuAvatar"></span><strong id="menuName"></strong></div>
                <a class="member-only" href="profil.html">${icon(ICONS.user)}Votre profil</a>
                <a class="member-only" href="wrapped.html">${icon(ICONS.gift)}Votre Wrapped</a>
                <a class="member-only" href="ecouter.html">${icon(ICONS.ear)}À écouter</a>
                <a href="carte.html">${icon(ICONS.map)}Carte du monde</a>
                <a id="modLink" href="moderation.html" hidden>${icon(ICONS.shield)}Modération</a>
                <button id="addBtn" class="member-only">${icon(ICONS.add)}Ajouter</button>
                <button id="importBtn" class="member-only">${icon(ICONS.imp)}Importer</button>
                <button id="logoutBtn" class="member-only">${icon(ICONS.out)}Se déconnecter</button>
                <button data-go="themes">${icon(ICONS.look)}<span>Apparence : <span id="themeName"></span></span>${icon(ICONS.next)}</button>
            </div>
            <div data-view="themes" hidden>
                <button data-go="main">${icon(ICONS.back)}Apparence</button>
                ${themes.map(([, id, label]) => `<button id="${id}" class="theme-choice">${label}</button>`).join("")}
            </div>
            <input type="file" id="importFile" accept=".json,application/json" hidden>
        </div>`;

    document.body.insertAdjacentHTML("beforeend", `
<dialog id="authDialog">
    <h2>Connexion</h2>
    <form id="authForm">
        <label>E-mail<input type="email" id="email" autocomplete="email" required></label>
        <label>Mot de passe<input type="password" id="password" autocomplete="current-password" minlength="6" required></label>
        <div class="row">
            <button class="theme-btn" value="login">Se connecter</button>
            <button class="theme-btn" value="signup">Créer un compte</button>
        </div>
    </form>
    <div class="row">
        <button type="button" class="theme-btn" data-provider="google">Continuer avec Google</button>
        <button type="button" class="theme-btn" data-provider="discord">Continuer avec Discord</button>
    </div>
    <div class="row">
        <button type="button" class="theme-btn" id="forgotBtn">Mot de passe oublié</button>
        <button type="button" class="theme-btn" data-close>Fermer</button>
    </div>
    <p id="authMsg" role="status"></p>
</dialog>
<dialog id="bandDialog">
    <h2 id="bandTitle"></h2>
    <form id="bandForm">
        <label>Nom<input id="fName" maxlength="120" required></label>
        <label>Origine (ville, pays)<input id="fOrigin" maxlength="120"></label>
        <label>Année de formation<input id="fYear" type="number" min="1900" max="2100"></label>
        <label>Année de séparation (vide si actif)<input id="fYearEnd" type="number" min="1900" max="2100"></label>
        <label>Genres (séparés par des virgules)<input id="fGenres"></label>
        <label>Membres actuels (séparés par des virgules)<input id="fMembers"></label>
        <label>Anecdote<textarea id="fAnecdote" rows="4" maxlength="2000"></textarea></label>
        <div class="wiki">
            <button type="button" class="theme-btn" id="wikiBtn">Remplir depuis Wikipédia</button>
            <label><input type="checkbox" id="wikiReplace"> remplacer aussi les champs déjà remplis</label>
            <ul id="wikiChoices"></ul>
            <p id="wikiMsg" role="status"></p>
        </div>
        <div class="row">
            <button class="theme-btn" id="saveBtn">Enregistrer</button>
            <button type="button" class="theme-btn" data-close>Annuler</button>
        </div>
    </form>
    <p id="bandMsg" role="status"></p>
</dialog>`);

    // ---------- Ouverture du menu ----------
    const menu = $("accountMenu"), button = $("accountBtn");
    const view = name => menu.querySelectorAll("[data-view]").forEach(v => { v.hidden = v.dataset.view !== name; });
    const open = on => { menu.hidden = !on; button.setAttribute("aria-expanded", on); if (on) view("main"); };
    button.onclick = () => open(menu.hidden);
    menu.addEventListener("click", e => {
        const go = e.target.closest("[data-go]");
        if (go) view(go.dataset.go);
        else if (e.target.closest("#addBtn, #importBtn, #logoutBtn")) open(false);
    });
    document.addEventListener("click", e => { if (!e.target.closest(".members-bar")) open(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") open(false); });

    // ---------- Thèmes ----------
    const event = window.EVENT;
    $("themeEvent").hidden = !event;
    function setTheme(name) {
        const found = themes.find(t => t[0] === name && (name !== "event" || event)) || themes.find(t => t[0] === "dark");
        const body = document.body;
        body.classList.remove(...[...body.classList].filter(c => /^(theme|ev)(-|$)/.test(c)));
        if (found[0] === "event") {
            if (event.className) body.classList.add(event.className);
            else body.classList.add("ev", "ev-" + (event.skin || event.id));
        } else if (found[0] !== "dark") body.classList.add("theme-" + found[0]);
        themes.forEach(([t, id]) => $(id).classList.toggle("active", t === found[0]));
        $("themeName").textContent = found[0] === "event" ? event.name : found[2];
        // le calendrier de l'Avent n'existe qu'avec le décor de Noël
        const advent = $("adventBtn"), today = window.TODAY || new Date();
        if (advent) advent.hidden = !(today.getMonth() === 11 && today.getDate() <= 24 && body.classList.contains("theme-noel"));
    }
    // pendant une occasion, son thème est celui par défaut, sauf choix fait depuis son début
    let saved = "dark", choice = null;
    try { saved = localStorage.getItem("theme") || "dark"; choice = localStorage.getItem("themeEvent"); } catch (e) {}
    setTheme(event && choice !== event.key ? "event" : saved);
    themes.forEach(([name, id]) => $(id).onclick = () => {
        setTheme(name);
        try {
            if (name === "event") return localStorage.removeItem("themeEvent");
            localStorage.setItem("theme", name);
            if (event) localStorage.setItem("themeEvent", event.key);
        } catch (e) {}
    });
    // thème saisonnier : Noël du 1er au 24 décembre
    const now = window.TODAY || new Date(), month = now.getMonth(), day = now.getDate();
    $("themeNoel").hidden = !(month === 11 && day <= 24);

    // ---------- Photo et pseudo ----------
    window.paintAvatar = (el, url, name) => {
        if (url && /^https:\/\//.test(url)) {
            const img = new Image();
            img.alt = "";
            img.referrerPolicy = "no-referrer";
            img.src = url;
            el.replaceChildren(img);
        } else el.textContent = (name || "?").charAt(0).toUpperCase();
    };

    async function showUser(session) {
        document.documentElement.classList.toggle("connected", !!session);
        $("modLink").hidden = true;
        if (!session) { button.textContent = "⋮"; button.classList.remove("has-user"); return; }
        const user = session.user;
        let { data: profile } = await db.from("profiles").select("*").eq("id", user.id).maybeSingle();
        // première connexion : on crée le profil (pseudo neutre, pas le nom Google)
        if (!profile) ({ data: profile } = await db.from("profiles").insert({ id: user.id }).select().maybeSingle());
        const name = profile?.username || "Mon compte";
        const url = profile?.avatar_url || user.user_metadata?.avatar_url; // photo Google/Discord : visible par vous seul
        button.classList.add("has-user");
        paintAvatar(button, url, name);
        paintAvatar($("menuAvatar"), url, name);
        $("menuName").textContent = name;
        const staff = await db.from("staff").select("role").eq("user_id", user.id).maybeSingle();
        $("modLink").hidden = !staff.data;
    }
    // setTimeout : pas d'appel à la base directement dans ce rappel (blocage supabase-js)
    db.auth.onAuthStateChange((event, session) => {
        if (event !== "TOKEN_REFRESHED") setTimeout(() => showUser(session), 0);
    });
    window.refreshAccount = async () => showUser((await db.auth.getSession()).data.session);
})();
