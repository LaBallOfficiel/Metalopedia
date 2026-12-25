// Carte du monde : les groupes regroupés par pays
(async () => {
    const $ = id => document.getElementById(id);
    // nom : [latitude, longitude, autres écritures]
    const COUNTRIES = {
        "France": [46.6, 2.4], "USA": [39.5, -98.4, "États-Unis", "United States", "US"], "Royaume-Uni": [53.0, -1.6, "UK", "Angleterre", "United Kingdom", "England"],
        "Écosse": [56.8, -4.2, "Scotland"], "Pays de Galles": [52.3, -3.7, "Wales"], "Irlande": [53.3, -8.0, "Ireland"], "Suède": [62.0, 15.0, "Sweden"],
        "Norvège": [61.0, 8.5, "Norway"], "Finlande": [63.5, 26.0, "Finland"], "Danemark": [56.0, 9.5, "Denmark"], "Islande": [65.0, -18.5, "Iceland"],
        "Allemagne": [51.1, 10.4, "Germany"], "Suisse": [46.8, 8.2, "Switzerland"], "Autriche": [47.6, 14.1, "Austria"], "Belgique": [50.6, 4.6, "Belgium"],
        "Pays-Bas": [52.2, 5.5, "Netherlands", "Hollande"], "Luxembourg": [49.8, 6.1], "Espagne": [40.2, -3.6, "Spain"], "Portugal": [39.6, -8.0],
        "Italie": [42.8, 12.6, "Italy"], "Andorre": [42.5, 1.6], "Grèce": [39.1, 22.9, "Greece"], "Pologne": [52.1, 19.4, "Poland"],
        "Tchéquie": [49.8, 15.5, "République tchèque", "Czech Republic"], "Slovaquie": [48.7, 19.7], "Hongrie": [47.2, 19.5, "Hungary"], "Roumanie": [45.9, 25.0, "Romania"],
        "Bulgarie": [42.7, 25.5], "Serbie": [44.0, 20.9], "Croatie": [45.1, 15.2], "Slovénie": [46.1, 14.8], "Ukraine": [49.0, 31.4], "Biélorussie": [53.7, 28.0],
        "Russie": [57.0, 45.0, "Russia"], "Estonie": [58.7, 25.5], "Lettonie": [56.9, 24.9], "Lituanie": [55.2, 23.9], "Malte": [35.9, 14.4],
        "Canada": [56.0, -106.0], "Mexique": [23.6, -102.5, "Mexico"], "Cuba": [21.5, -79.5], "Brésil": [-10.8, -52.9, "Brazil"], "Argentine": [-35.4, -65.2, "Argentina"],
        "Chili": [-35.7, -71.5, "Chile"], "Colombie": [4.6, -74.3, "Colombia"], "Pérou": [-9.2, -75.0], "Uruguay": [-32.8, -56.0], "Venezuela": [7.1, -66.2], "Équateur": [-1.8, -78.2],
        "Japon": [36.5, 138.3, "Japan"], "Chine": [35.9, 104.2], "Corée du Sud": [36.4, 127.9], "Taïwan": [23.7, 121.0], "Inde": [22.4, 79.0, "India"],
        "Indonésie": [-2.5, 118.0], "Philippines": [12.9, 121.8], "Thaïlande": [15.9, 101.0], "Singapour": [1.35, 103.8], "Malaisie": [4.2, 102.0], "Viêt Nam": [16.0, 107.8],
        "Mongolie": [46.9, 103.8], "Népal": [28.4, 84.1], "Iran": [32.4, 53.7], "Irak": [33.2, 43.7], "Israël": [31.0, 34.9], "Liban": [33.9, 35.9], "Turquie": [39.0, 35.2, "Turkey"],
        "Arabie saoudite": [23.9, 45.1], "Égypte": [26.8, 30.8, "Egypt"], "Maroc": [31.8, -7.1], "Algérie": [28.0, 1.7], "Tunisie": [34.0, 9.6], "Afrique du Sud": [-30.6, 22.9],
        "Botswana": [-22.3, 24.7], "Kenya": [0.0, 37.9], "Australie": [-25.3, 133.8, "Australia"], "Nouvelle-Zélande": [-41.5, 172.8, "New Zealand"]
    };
    const key = s => s.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase();
    const alias = new Map();
    for (const [name, [, , ...others]] of Object.entries(COUNTRIES)) [name, ...others].forEach(a => alias.set(key(a), name));

    const bands = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("bands").select("id,name,origin").order("name").range(from, from + 999);
        if (error) return $("mapInfo").textContent = "Impossible de charger les groupes.";
        bands.push(...data);
        if (data.length < 1000) break;
    }
    const groups = new Map();
    for (const b of bands) {
        const raw = b.origin.split(",").pop().trim();
        const name = alias.get(key(raw)) || (raw ? "Autres : " + raw : "Pays non précisé");
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(b);
    }
    const sorted = [...groups].sort((a, b) => b[1].length - a[1].length);
    $("mapInfo").textContent = `${bands.length} groupes dans ${sorted.filter(([n]) => COUNTRIES[n]).length} pays. Cliquez sur un cercle ou un pays.`;

    function select(name) {
        $("mapTitle").textContent = `${name} (${groups.get(name).length})`;
        $("mapBands").innerHTML = groups.get(name).map(b => `<li><a href="groupe.html?id=${encodeURIComponent(b.id)}">${esc(b.name)}</a> <span class="muted">${esc(b.origin.split(",").slice(0, -1).join(","))}</span></li>`).join("");
        document.querySelectorAll("#countries button").forEach(c => c.classList.toggle("active", c.dataset.name === name));
    }
    $("countries").replaceChildren(...sorted.map(([name, list]) => {
        const chip = Object.assign(document.createElement("button"), { type: "button", className: "chip", textContent: `${name} · ${list.length}` });
        chip.dataset.name = name;
        chip.onclick = () => { select(name); $("mapTitle").scrollIntoView({ behavior: "smooth", block: "nearest" }); };
        return chip;
    }));

    // sans la bibliothèque de carte, la liste des pays reste utilisable
    if (!window.L) return $("map").hidden = true;
    const map = L.map("map", { minZoom: 1, maxZoom: 6, worldCopyJump: true }).setView([30, 5], 2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    const color = getComputedStyle(document.body).getPropertyValue("--accent").trim() || "#c8202b";
    for (const [name, list] of sorted) {
        if (!COUNTRIES[name]) continue;
        const [lat, lng] = COUNTRIES[name];
        L.circleMarker([lat, lng], { radius: 6 + Math.sqrt(list.length) * 2.6, color: "#fff", weight: 1.5, fillColor: color, fillOpacity: .85 })
            .bindTooltip(`${name} : ${list.length} groupe${list.length > 1 ? "s" : ""}`).on("click", () => select(name)).addTo(map);
    }
})();
