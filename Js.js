// Empêche le contenu saisi par les membres d'être interprété comme du HTML
const esc = v => String(v ?? "").replace(/[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function loadBands() {
    const all = [];
    // Supabase renvoie 1000 lignes maximum par requête
    for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("bands").select("*").order("id").range(from, from + 999);
        if (error) throw error;
        all.push(...data);
        if (data.length < 1000) break;
    }
    return all.map(b => ({
        id: b.id,
        name: b.name,
        origin: b.origin,
        year: b.year,
        yearEnd: b.year_end,
        genre: b.genres,
        anecdote: b.anecdote,
        membres: b.members,
        detailPage: `groupe.html?id=${encodeURIComponent(b.id)}`
    }));
}


// Une image par groupe pour la vignette : le logo en priorité, sinon la première photo
async function loadThumbs() {
    const map = new Map();
    for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("band_media").select("band_id,kind,path").order("created_at").range(from, from + 999);
        if (error) { console.warn("Vignettes indisponibles :", error.message); break; }
        data.forEach(m => { if (!map.has(m.band_id) || m.kind === "logo") map.set(m.band_id, m.path); });
        if (data.length < 1000) break;
    }
    return map;
}

document.addEventListener("DOMContentLoaded", async () => {
    const $ = id => document.getElementById(id);
    const list = $("list"), searchBar = $("searchBar"), sentinel = $("sentinel");
    const paysFilter = $("paysFilter"), anneeFilter = $("anneeFilter"), statusFilter = $("statusFilter");
    const BATCH = 24; // cartes créées à chaque fois qu'on approche du bas

    let bands = [], loadError = false, thumbs = new Map();
    let shown = [], rendered = 0, genre = "", favoritesOnly = false;
    let favorites = [];
    try { favorites = JSON.parse(localStorage.getItem("favorites")) || []; } catch (e) {}

    list.textContent = "Chargement des groupes…";
    try {
        [bands, thumbs] = await Promise.all([loadBands(), loadThumbs()]);
    } catch (err) {
        console.error("Chargement impossible :", err);
        loadError = true;
    }
    bands.sort((a, b) => a.name.localeCompare(b.name));

    const genresOf = b => [].concat(b.genre);
    const countryOf = b => b.origin.split(",").pop().trim();
    const period = b => `${b.year ?? "?"} – ${b.yearEnd ?? "aujourd'hui"}`;

    // Calendrier Stranger Things - Du 25 décembre au 1er janvier
    const strangerDays = [
        { day: 25, type: "intro", message: "Bienvenue dans le compte à rebours de la Saison 5 !" },
        { day: 26, type: "announce", message: "🎬 ANNONCE OFFICIELLE 🎬\n\nLa Saison 5 de Stranger Things sortira en 2025 !\n\nNetflix a confirmé que ce sera la saison finale de la série culte." },
        { day: 27, type: "anecdote", message: "Le Demogorgon original était joué par deux acteurs en costume. Ses mouvements étaient chorégraphiés comme une danse pour rendre la créature plus fluide." },
        { day: 28, type: "anecdote", message: "Millie Bobby Brown se rasait vraiment la tête pour la saison 1. Elle a porté une perruque pour les saisons suivantes." },
        { day: 29, type: "anecdote", message: "Le générique d'introduction s'inspire directement des romans de Stephen King des années 80, notamment l'adaptation de 'Christine' (1983)." },
        { day: 30, type: "anecdote", message: "Hawkins National Laboratory a été filmé dans une vraie centrale désaffectée en Géorgie. L'atmosphère terrifiante était naturelle !" },
        { day: 31, type: "anecdote", message: "La chanson 'Running Up That Hill' de Kate Bush a connu une renaissance massive grâce à la saison 4, atteignant le top des charts 37 ans après sa sortie." },
        { day: 1, type: "announce", message: "🎉 BONNE ANNÉE 2025 ! 🎉\n\nCette année marque le grand final de Stranger Things !\n\nLa Saison 5 arrive bientôt... Préparez-vous pour l'ultime bataille contre le Monde à l'Envers." }
    ];

    const strangerEmojis = ["🔦", "🎭", "🚲", "⚡", "🍔", "🎮", "📻", "🌲"];

    // Initialiser le calendrier Stranger Things
    function initStrangerCalendar() {
        const strangerGrid = document.getElementById('strangerGrid');
        if (!strangerGrid) return;

        const today = new Date();
        const currentMonth = today.getMonth(); // 11 = décembre, 0 = janvier
        const currentDay = today.getDate();
        
        // MODE PRODUCTION : Les cases s'ouvrent selon les dates réelles
        const testMode = false; // NE PAS MODIFIER - Mode production activé
        
        // Charger les cases ouvertes
        let openedDays = [];
        try {
            const saved = localStorage.getItem('strangerOpened');
            if (saved) openedDays = JSON.parse(saved);
        } catch(e) {
            console.log("Erreur chargement calendrier Stranger Things");
        }

        strangerDays.forEach((item, index) => {
            const dayDiv = document.createElement('div');
            dayDiv.className = 'stranger-day';
            dayDiv.dataset.day = item.day;
            dayDiv.dataset.emoji = strangerEmojis[index % strangerEmojis.length];
            
            // Logique pour décembre (mois 11) et janvier (mois 0)
            let canOpen = false;
            if (testMode) {
                // MODE TEST : Tout est déverrouillé
                canOpen = true;
            } else {
                // MODE PRODUCTION : Vérifier les dates réelles
                if (item.day >= 25) {
                    // Jours de décembre (25-31)
                    canOpen = currentMonth === 11 && currentDay >= item.day;
                } else {
                    // Jour de janvier (1er)
                    canOpen = (currentMonth === 0 && currentDay >= item.day) || (currentMonth === 11 && currentDay === 31);
                }
            }
            
            const isOpened = openedDays.includes(item.day);
            const isToday = (item.day >= 25 && currentMonth === 11 && currentDay === item.day) || 
                           (item.day === 1 && currentMonth === 0 && currentDay === 1);
            
            if (!canOpen) {
                dayDiv.classList.add('locked');
            }
            
            if (isOpened) {
                dayDiv.classList.add('opened');
            }
            
            if (isToday && !isOpened) {
                dayDiv.classList.add('today');
            }
            
            const displayDay = item.day === 1 ? "1er" : item.day;
            dayDiv.innerHTML = `<span class="day-number">${displayDay}</span>`;
            
            dayDiv.addEventListener('click', () => {
                if (!canOpen) {
                    const monthName = item.day >= 25 ? "décembre" : "janvier";
                    alert(`🔦 Patience ! Cette case s'ouvrira le ${item.day} ${monthName} ! 🔦`);
                    return;
                }
                
                // Marquer comme ouvert
                if (!openedDays.includes(item.day)) {
                    openedDays.push(item.day);
                    try {
                        localStorage.setItem('strangerOpened', JSON.stringify(openedDays));
                    } catch(e) {
                        console.log("Erreur sauvegarde calendrier");
                    }
                    dayDiv.classList.add('opened');
                }
                
                // Fermer le calendrier
                const strangerCalendar = document.getElementById('strangerCalendar');
                const overlay = document.querySelector('.advent-overlay');
                strangerCalendar.classList.remove('open');
                overlay.classList.remove('show');
                
                // Afficher le message
                showStrangerMessage(item);
            });
            
            strangerGrid.appendChild(dayDiv);
        });
    }

    // Afficher le message Stranger Things
    function showStrangerMessage(item) {
        const dayText = item.day === 1 ? "1er janvier" : `${item.day} décembre`;
        
        if (item.type === "announce") {
            alert(`🔦 ${dayText} 🔦\n\n${item.message}`);
        } else if (item.type === "anecdote") {
            alert(`🔦 Le saviez-vous ? (${dayText}) 🔦\n\n${item.message}`);
        } else {
            alert(`🔦 ${dayText} 🔦\n\n${item.message}`);
        }
    }

    // Initialiser le calendrier Stranger Things
    initStrangerCalendar();

    // Calendrier de l'Avent - Groupes par jour avec styles différents
    const adventBands = [
        { day: 1, band: "Black Sabbath", genre: "Heavy Metal" },
        { day: 2, band: "Mayhem", genre: "Black Metal" },
        { day: 3, band: "Meshuggah", genre: "Djent" },
        { day: 4, band: "Nightwish", genre: "Symphonic Metal" },
        { day: 5, band: "Cannibal Corpse", genre: "Death Metal" },
        { day: 6, band: "Metallica", genre: "Thrash Metal" },
        { day: 7, band: "Sleep", genre: "Stoner Metal" },
        { day: 8, band: "Korn", genre: "Nu Metal" },
        { day: 9, band: "Opeth", genre: "Progressive Death Metal" },
        { day: 10, band: "Rammstein", genre: "Industrial Metal" },
        { day: 11, band: "Lamb of God", genre: "Groove Metal" },
        { day: 12, band: "DragonForce", genre: "Power Metal" },
        { day: 13, band: "Burzum", genre: "Atmospheric Black Metal" },
        { day: 14, band: "Deftones", genre: "Alternative Metal" },
        { day: 15, band: "Ghost", genre: "Non Qualifiable" },
        { day: 16, band: "Alcest", genre: "Blackgaze" },
        { day: 17, band: "Eluveitie", genre: "Folk Metal" },
        { day: 18, band: "Gojira", genre: "Progressive Metal" },
        { day: 19, band: "Slipknot", genre: "Nu Metal" },
        { day: 20, band: "Architects", genre: "Metalcore" },
        { day: 21, band: "Type O Negative", genre: "Gothic Metal" },
        { day: 22, band: "Sabaton", genre: "Power Metal" },
        { day: 23, band: "Tool", genre: "Progressive Metal" },
        { day: 24, band: "Iron Maiden", genre: "Heavy Metal" }
    ];

    const adventEmojis = ["🎁", "⭐", "🔔", "🕯️", "❄️", "🎄", "🎅", "🦌", "⛄", "🎀", "🌟", "🎊"];

    // Initialiser le calendrier de l'Avent
    function initAdventCalendar() {
        const adventGrid = document.getElementById('adventGrid');
        if (!adventGrid) return;

        const today = new Date();
        const currentMonth = today.getMonth(); // 0 = janvier, 11 = décembre
        const currentDay = today.getDate();
        
        // Charger les cases ouvertes
        let openedDays = [];
        try {
            const saved = localStorage.getItem('adventOpened');
            if (saved) openedDays = JSON.parse(saved);
        } catch(e) {
            console.log("Erreur chargement calendrier");
        }

        adventBands.forEach((item, index) => {
            const dayDiv = document.createElement('div');
            dayDiv.className = 'advent-day';
            dayDiv.dataset.day = item.day;
            dayDiv.dataset.emoji = adventEmojis[index % adventEmojis.length];
            
            // Vérifier si la case peut être ouverte
            const canOpen = currentMonth === 11 && currentDay >= item.day; // Décembre = mois 11
            const isOpened = openedDays.includes(item.day);
            const isToday = currentMonth === 11 && currentDay === item.day;
            
            if (!canOpen) {
                dayDiv.classList.add('locked');
            }
            
            if (isOpened) {
                dayDiv.classList.add('opened');
            }
            
            if (isToday && !isOpened) {
                dayDiv.classList.add('today');
            }
            
            dayDiv.innerHTML = `<span class="day-number">${item.day}</span>`;
            
            dayDiv.addEventListener('click', () => {
                if (!canOpen) {
                    alert(`🎄 Patience ! Cette case s'ouvrira le ${item.day} décembre ! 🎄`);
                    return;
                }
                
                // Marquer comme ouvert
                if (!openedDays.includes(item.day)) {
                    openedDays.push(item.day);
                    try {
                        localStorage.setItem('adventOpened', JSON.stringify(openedDays));
                    } catch(e) {
                        console.log("Erreur sauvegarde calendrier");
                    }
                    dayDiv.classList.add('opened');
                }
                
                // Fermer le calendrier
                adventCalendar.classList.remove('open');
                overlay.classList.remove('show');
                
                // Afficher le groupe du jour
                showAdventBand(item.band, item.genre, item.day);
            });
            
            adventGrid.appendChild(dayDiv);
        });
    }

    function showAdventBand(bandName) {
        const band = bands.find(b => b.name === bandName);
        if (band) openBand(band);
    }

    // Initialiser le calendrier
    initAdventCalendar();

    // Gestion ouverture/fermeture du calendrier
    const adventBtn = document.getElementById('adventBtn');
    const adventCalendar = document.getElementById('adventCalendar');
    const closeAdvent = document.getElementById('closeAdvent');
    
    const strangerBtn = document.getElementById('strangerBtn');
    const strangerCalendar = document.getElementById('strangerCalendar');
    const closeStranger = document.getElementById('closeStranger');
    
    // Créer l'overlay
    const overlay = document.createElement('div');
    overlay.className = 'advent-overlay';
    document.body.appendChild(overlay);
    
    if (adventBtn) {
        adventBtn.addEventListener('click', () => {
            adventCalendar.classList.add('open');
            overlay.classList.add('show');
        });
    }
    
    if (closeAdvent) {
        closeAdvent.addEventListener('click', () => {
            adventCalendar.classList.remove('open');
            overlay.classList.remove('show');
        });
    }
    
    if (strangerBtn) {
        strangerBtn.addEventListener('click', () => {
            strangerCalendar.classList.add('open');
            overlay.classList.add('show');
        });
    }
    
    if (closeStranger) {
        closeStranger.addEventListener('click', () => {
            strangerCalendar.classList.remove('open');
            overlay.classList.remove('show');
        });
    }
    
    // Fermer en cliquant sur l'overlay
    overlay.addEventListener('click', () => {
        adventCalendar.classList.remove('open');
        strangerCalendar.classList.remove('open');
        overlay.classList.remove('show');
    });

    // ---------- Filtres ----------
    function fill(select, values) {
        values.forEach(v => select.add(new Option(v, v)));
    }
    fill(paysFilter, [...new Set(bands.map(countryOf).filter(Boolean))].sort());
    fill(anneeFilter, [...new Set(bands.map(b => b.year).filter(Boolean))].sort((a, b) => a - b));

    // genres regroupés par famille : une ligne de familles, puis leurs sous-genres
    const families = [
        ["Heavy / Power", /heavy|power|speed|glam|hair|nwobhm|neoclass|hard rock/i],
        ["Thrash", /thrash|groove|crossover/i],
        ["Death / Grind", /death|grind|brutal/i],
        ["Black", /black|viking|pagan/i],
        ["Doom / Stoner", /doom|stoner|sludge|drone/i],
        ["Core", /core/i],
        ["Prog", /prog|djent|math/i],
        ["Folk / Sympho / Gothic", /folk|symph|goth|celtic|pirate|opera|medieval/i],
        ["Nu / Indus / Alternatif", /\bnu\b|alternative|industrial|rap/i]
    ];
    const count = new Map();
    bands.forEach(b => genresOf(b).forEach(g => count.set(g, (count.get(g) || 0) + 1)));
    const genres = [...count.keys()].sort((a, b) => count.get(b) - count.get(a));
    const others = genres.filter(g => !families.some(([, re]) => re.test(g)));
    const groups = families.map(([label, re]) => ({ label, list: genres.filter(g => re.test(g)) }))
        .concat({ label: "Autres", list: others })
        .filter(f => f.list.length);
    let family = null;

    function chip(label, active, onclick) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "chip" + (active ? " active" : "");
        el.textContent = label;
        el.onclick = onclick;
        return el;
    }
    function pick(f, g) {
        family = f;
        genre = g;
        drawChips();
        apply();
    }
    function drawChips() {
        $("chips").replaceChildren(chip("Tous", !family, () => pick(null, "")),
            ...groups.map(f => chip(f.label, family === f, () => pick(f, ""))));
        $("subchips").hidden = !family;
        $("subchips").replaceChildren(...(family ? [
            chip("Tout " + family.label, !genre, () => pick(family, "")),
            ...family.list.map(g => chip(`${g} (${count.get(g)})`, genre === g, () => pick(family, g)))
        ] : []));
    }
    drawChips();

    function apply() {
        const text = searchBar.value.trim().toLowerCase();
        shown = bands.filter(b =>
            b.name.toLowerCase().includes(text) &&
            (genre ? genresOf(b).includes(genre) : !family || genresOf(b).some(g => family.list.includes(g))) &&
            (paysFilter.value === "allPays" || countryOf(b) === paysFilter.value) &&
            (anneeFilter.value === "allAnnees" || b.year == anneeFilter.value) &&
            (statusFilter.value === "allStatus" || (statusFilter.value === "actif") === (b.yearEnd === null)) &&
            (!favoritesOnly || favorites.includes(b.name)));
        $("countNumber").textContent = shown.length;
        $("clearSearch").classList.toggle("show", !!searchBar.value);
        $("homeBtn").classList.toggle("active", !favoritesOnly);
        $("favoritesBtn").classList.toggle("active", favoritesOnly);
        list.innerHTML = "";
        rendered = 0;
        window.scrollTo(0, 0);
        if (loadError) list.textContent = "Impossible de charger les groupes. Réessayez dans un instant.";
        else if (!shown.length) list.textContent = favoritesOnly ? "Aucun favori ne correspond." : "Aucun groupe trouvé.";
        else renderMore();
    }

    // ---------- Grille générée au défilement ----------
    function thumb(b) {
        const path = thumbs.get(b.id);
        if (path) {
            const url = db.storage.from("band-media").getPublicUrl(path).data.publicUrl;
            return `<img src="${esc(url)}" alt="" loading="lazy">`;
        }
        return `<span class="thumb-name">${esc(b.name)}</span>`;
    }
    const star = b => `<button type="button" class="favorite-btn ${favorites.includes(b.name) ? "active" : ""}" data-band="${esc(b.name)}" aria-label="Favori">★</button>`;

    function renderMore() {
        const next = shown.slice(rendered, rendered + BATCH);
        list.insertAdjacentHTML("beforeend", next.map(b => `
            <article class="card" data-id="${esc(b.id)}">
                <button type="button" class="thumb" aria-label="${esc(b.name)}">
                    ${thumb(b)}
                    <span class="sleeve-foot"><span>${esc(b.year ?? "?")}${b.yearEnd ? "–" + esc(b.yearEnd) : ""}</span><span>${esc(countryOf(b))}</span></span>
                </button>
                <div class="meta">
                    <div class="meta-text">
                        <h3>${esc(b.name)}</h3>
                        <p>${esc(genresOf(b).join(" / "))}</p>
                    </div>
                    ${star(b)}
                </div>
            </article>`).join(""));
        rendered += next.length;
        // relance l'observation : le bas est peut-être encore visible
        observer.unobserve(sentinel);
        if (rendered < shown.length) observer.observe(sentinel);
    }
    const observer = new IntersectionObserver(entries => {
        if (entries[0].isIntersecting && rendered < shown.length) renderMore();
    }, { rootMargin: "600px" });

    // ---------- Fiche d'un groupe ----------
    function openBand(b) {
        $("viewBody").innerHTML = `<div class="view-cols"><section>
            <div class="thumb">${thumb(b)}</div>
            <div class="band-header"><h2>${esc(b.name)}</h2>${star(b)}</div>
            <p><strong>Origine :</strong> ${esc(b.origin)}</p>
            <p><strong>Période d'activité :</strong> ${esc(period(b))}</p>
            <p><strong>Genre(s) :</strong> ${esc(genresOf(b).join(", "))}</p>
            <p><strong>Anecdote :</strong> ${esc(b.anecdote)}</p>
            <p><strong>Membres actuels :</strong> ${esc(b.membres.join(", "))}</p>
            <div class="row">
                <a href="${b.detailPage}" class="theme-btn">Page détail</a>
                <button type="button" class="theme-btn edit-btn" data-id="${esc(b.id)}">Modifier</button>
            </div></section><aside class="reviews"></aside></div>`;
        showReviews(b.id, $("viewBody").querySelector(".reviews"));
        $("viewDialog").showModal();
    }

    list.addEventListener("click", e => {
        const card = e.target.closest(".card");
        if (card && !e.target.closest(".favorite-btn")) openBand(bands.find(b => String(b.id) === card.dataset.id));
    });

    document.addEventListener("click", e => {
        const btn = e.target.closest(".favorite-btn");
        if (!btn) return;
        const name = btn.dataset.band;
        const add = !favorites.includes(name);
        favorites = add ? [...favorites, name] : favorites.filter(n => n !== name);
        try { localStorage.setItem("favorites", JSON.stringify(favorites)); } catch (err) {}
        document.querySelectorAll(".favorite-btn").forEach(s => {
            if (s.dataset.band === name) s.classList.toggle("active", add);
        });
        if (favoritesOnly && !add) apply();
    });

    // ---------- Menu et recherche ----------
    searchBar.addEventListener("input", apply);
    $("clearSearch").onclick = () => { searchBar.value = ""; apply(); };
    [paysFilter, anneeFilter, statusFilter].forEach(s => s.addEventListener("change", apply));
    $("homeBtn").onclick = () => { favoritesOnly = false; apply(); };
    $("favoritesBtn").onclick = () => { favoritesOnly = true; apply(); };
    $("randomBtn").onclick = () => {
        if (shown.length) openBand(shown[Math.floor(Math.random() * shown.length)]);
        else alert("Aucun groupe disponible avec ces filtres !");
    };
    $("firstBtn").onclick = () => { if (shown.length) openBand(shown[0]); };
    $("menuBtn").onclick = () => document.body.classList.toggle("menu-toggled");

    // Système de thèmes
    const themeDark = document.getElementById('themeDark');
    const themeLight = document.getElementById('themeLight');
    const themeColor = document.getElementById('themeColor');
    const themeNoel = document.getElementById('themeNoel');
    const themeStranger = document.getElementById('themeStranger');
    const body = document.body;

    // Vérifier si on est entre le 25 décembre et le 1er janvier
    function isStrangerThingsPeriod() {
        const today = new Date();
        const month = today.getMonth(); // 11 = décembre, 0 = janvier
        const day = today.getDate();
        
        // Du 25 au 31 décembre OU le 1er janvier
        return (month === 11 && day >= 25) || (month === 0 && day === 1);
    }

    // Vérifier si on est dans la période de Noël (1er au 24 décembre)
    function isNoelPeriod() {
        const today = new Date();
        const month = today.getMonth(); // 11 = décembre
        const day = today.getDate();
        
        // Du 1er au 24 décembre uniquement
        return month === 11 && day >= 1 && day <= 24;
    }

    // Masquer/afficher les boutons de thème selon la période
    function updateThemeButtons() {
        if (isStrangerThingsPeriod()) {
            // Période Stranger Things (25 déc - 1er jan) : cacher Noël, montrer Stranger Things
            if (themeNoel) themeNoel.style.display = 'none';
            if (themeStranger) themeStranger.style.display = 'inline-block';
        } else if (isNoelPeriod()) {
            // Période Noël (1-24 déc) : montrer Noël, cacher Stranger Things
            if (themeNoel) themeNoel.style.display = 'inline-block';
            if (themeStranger) themeStranger.style.display = 'none';
        } else {
            // Reste de l'année : cacher les deux thèmes
            if (themeNoel) themeNoel.style.display = 'none';
            if (themeStranger) themeStranger.style.display = 'none';
        }
    }

    // Appeler au chargement
    updateThemeButtons();

    if (themeDark && themeLight && themeColor && themeNoel && themeStranger) {
        console.log("Boutons de thème trouvés !");

        try {
            const savedTheme = localStorage.getItem('theme') || 'dark';
            body.className = savedTheme === 'dark' ? '' : `theme-${savedTheme}`;
            document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
            if (savedTheme === 'dark') themeDark.classList.add('active');
            else if (savedTheme === 'light') themeLight.classList.add('active');
            else if (savedTheme === 'color') themeColor.classList.add('active');
            else if (savedTheme === 'noel') themeNoel.classList.add('active');
            else if (savedTheme === 'stranger') themeStranger.classList.add('active');
        } catch(e) {
            console.log("Erreur chargement thème:", e);
        }

        themeDark.addEventListener('click', () => {
            console.log("Thème sombre cliqué");
            body.className = '';
            document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
            themeDark.classList.add('active');
            try {
                localStorage.setItem('theme', 'dark');
            } catch(e) {
                console.log("localStorage non disponible");
            }
        });

        themeLight.addEventListener('click', () => {
            console.log("Thème clair cliqué");
            body.className = 'theme-light';
            document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
            themeLight.classList.add('active');
            try {
                localStorage.setItem('theme', 'light');
            } catch(e) {
                console.log("localStorage non disponible");
            }
        });

        themeColor.addEventListener('click', () => {
            console.log("Thème coloré cliqué");
            body.className = 'theme-color';
            document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
            themeColor.classList.add('active');
            try {
                localStorage.setItem('theme', 'color');
            } catch(e) {
                console.log("localStorage non disponible");
            }
        });

        themeNoel.addEventListener('click', () => {
            console.log("Thème Noël cliqué");
            body.className = 'theme-noel';
            document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
            themeNoel.classList.add('active');
            try {
                localStorage.setItem('theme', 'noel');
            } catch(e) {
                console.log("localStorage non disponible");
            }
        });

        themeStranger.addEventListener('click', () => {
            console.log("Thème Stranger Things cliqué");
            body.className = 'theme-stranger';
            document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
            themeStranger.classList.add('active');
            try {
                localStorage.setItem('theme', 'stranger');
            } catch(e) {
                console.log("localStorage non disponible");
            }
        });
    } else {
        console.error("ERREUR: Boutons de thème non trouvés dans le HTML !");
    }

    apply();
});
