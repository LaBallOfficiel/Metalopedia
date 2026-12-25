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
    const CODES = {"France": "FR", "USA": "US", "Royaume-Uni": "GB", "Écosse": "GB", "Pays de Galles": "GB", "Irlande": "IE", "Suède": "SE", "Norvège": "NO", "Finlande": "FI", "Danemark": "DK", "Islande": "IS", "Allemagne": "DE", "Suisse": "CH", "Autriche": "AT", "Belgique": "BE", "Pays-Bas": "NL", "Luxembourg": "LU", "Espagne": "ES", "Portugal": "PT", "Italie": "IT", "Andorre": "AD", "Grèce": "GR", "Pologne": "PL", "Tchéquie": "CZ", "Slovaquie": "SK", "Hongrie": "HU", "Roumanie": "RO", "Bulgarie": "BG", "Serbie": "RS", "Croatie": "HR", "Slovénie": "SI", "Ukraine": "UA", "Biélorussie": "BY", "Russie": "RU", "Estonie": "EE", "Lettonie": "LV", "Lituanie": "LT", "Malte": "MT", "Canada": "CA", "Mexique": "MX", "Cuba": "CU", "Brésil": "BR", "Argentine": "AR", "Chili": "CL", "Colombie": "CO", "Pérou": "PE", "Uruguay": "UY", "Venezuela": "VE", "Équateur": "EC", "Japon": "JP", "Chine": "CN", "Corée du Sud": "KR", "Taïwan": "TW", "Inde": "IN", "Indonésie": "ID", "Philippines": "PH", "Thaïlande": "TH", "Singapour": "SG", "Malaisie": "MY", "Viêt Nam": "VN", "Mongolie": "MN", "Népal": "NP", "Iran": "IR", "Irak": "IQ", "Israël": "IL", "Liban": "LB", "Turquie": "TR", "Arabie saoudite": "SA", "Égypte": "EG", "Maroc": "MA", "Algérie": "DZ", "Tunisie": "TN", "Afrique du Sud": "ZA", "Botswana": "BW", "Kenya": "KE", "Australie": "AU", "Nouvelle-Zélande": "NZ"};
    // régions et États : "nom": [latitude, longitude, code d'État américain]
    const REGIONS = {
        FR: { "Auvergne-Rhône-Alpes": [45.4, 4.4], "Bourgogne-Franche-Comté": [47.2, 4.8], "Bretagne": [48.1, -2.9], "Centre-Val de Loire": [47.5, 1.7], "Corse": [42.1, 9.1], "Grand Est": [48.7, 5.6], "Hauts-de-France": [50.0, 2.8], "Île-de-France": [48.7, 2.5], "Normandie": [49.1, 0.1], "Nouvelle-Aquitaine": [45.2, 0.2], "Occitanie": [43.7, 2.1], "Pays de la Loire": [47.5, -0.8], "Provence-Alpes-Côte d'Azur": [43.9, 6.1], "PACA": [43.9, 6.1], "Alsace": [48.3, 7.5], "Lorraine": [48.9, 6.2], "Auvergne": [45.7, 3.1], "Aquitaine": [44.4, -0.4], "Pays Basque": [43.3, -1.4], "Limousin": [45.7, 1.6], "Savoie": [45.5, 6.4] },
        US: { "Alabama": [32.8, -86.8, "AL"], "Alaska": [64.2, -152.5, "AK"], "Arizona": [34.3, -111.7, "AZ"], "Arkansas": [34.9, -92.4, "AR"], "Californie": [37.2, -119.5, "CA"], "California": [37.2, -119.5, "CA"], "Colorado": [39.0, -105.5, "CO"], "Connecticut": [41.6, -72.7, "CT"], "Delaware": [39.0, -75.5, "DE"], "Floride": [28.6, -82.4, "FL"], "Florida": [28.6, -82.4, "FL"], "Géorgie": [32.7, -83.4, "GA"], "Georgia": [32.7, -83.4, "GA"], "Hawaï": [20.3, -156.4, "HI"], "Idaho": [44.4, -114.6, "ID"], "Illinois": [40.0, -89.2, "IL"], "Indiana": [39.9, -86.3, "IN"], "Iowa": [42.1, -93.5, "IA"], "Kansas": [38.5, -98.4, "KS"], "Kentucky": [37.5, -85.3, "KY"], "Louisiane": [31.0, -92.0, "LA"], "Louisiana": [31.0, -92.0, "LA"], "Maine": [45.4, -69.2, "ME"], "Maryland": [39.0, -76.8, "MD"], "Massachusetts": [42.3, -71.8, "MA"], "Michigan": [44.3, -85.4, "MI"], "Minnesota": [46.3, -94.3, "MN"], "Mississippi": [32.7, -89.7, "MS"], "Missouri": [38.4, -92.5, "MO"], "Montana": [47.0, -109.6, "MT"], "Nebraska": [41.5, -99.8, "NE"], "Nevada": [39.3, -116.6, "NV"], "New Hampshire": [43.7, -71.6, "NH"], "New Jersey": [40.2, -74.7, "NJ"], "Nouveau-Mexique": [34.4, -106.1, "NM"], "État de New York": [42.9, -75.5, "NY"], "Caroline du Nord": [35.5, -79.4, "NC"], "North Carolina": [35.5, -79.4, "NC"], "Dakota du Nord": [47.5, -100.3, "ND"], "Ohio": [40.3, -82.8, "OH"], "Oklahoma": [35.6, -97.5, "OK"], "Oregon": [43.9, -120.6, "OR"], "Pennsylvanie": [40.9, -77.8, "PA"], "Pennsylvania": [40.9, -77.8, "PA"], "Rhode Island": [41.7, -71.6, "RI"], "Caroline du Sud": [33.9, -80.9, "SC"], "Dakota du Sud": [44.4, -100.2, "SD"], "Tennessee": [35.9, -86.4, "TN"], "Texas": [31.5, -99.3, "TX"], "Utah": [39.3, -111.7, "UT"], "Vermont": [44.1, -72.7, "VT"], "Virginie": [37.5, -78.9, "VA"], "Virginia": [37.5, -78.9, "VA"], "Washington": [47.4, -120.4, "WA"], "Virginie-Occidentale": [38.6, -80.6, "WV"], "Wisconsin": [44.6, -90.0, "WI"], "Wyoming": [43.0, -107.6, "WY"], "Long Island": [40.8, -73.2, "NY"] },
        GB: { "Dorset": [50.75, -2.33], "Suffolk": [52.19, 0.97], "Norfolk": [52.67, 0.95], "Kent": [51.2, 0.7], "Essex": [51.76, 0.58], "Surrey": [51.27, -0.42], "Sussex": [50.93, -0.2], "Cornouailles": [50.4, -4.8], "Devon": [50.7, -3.8], "Yorkshire": [53.96, -1.2], "Lancashire": [53.8, -2.6], "Midlands": [52.6, -1.6], "Highlands": [57.5, -4.8] },
        DE: { "Bavière": [48.9, 11.4], "Bade-Wurtemberg": [48.6, 9.0], "Rhénanie-du-Nord-Westphalie": [51.5, 7.5], "Basse-Saxe": [52.8, 9.1], "Hesse": [50.6, 9.0], "Saxe": [51.0, 13.3], "Thuringe": [50.9, 11.0], "Schleswig-Holstein": [54.2, 9.8] },
        CA: { "Québec": [46.9, -71.3], "Ontario": [44.5, -79.5], "Colombie-Britannique": [50.0, -122.0], "Alberta": [53.0, -114.0], "Manitoba": [50.5, -97.5], "Nouvelle-Écosse": [45.0, -63.5] },
        AU: { "Victoria": [-37.0, 144.5], "Nouvelle-Galles du Sud": [-32.5, 147.0], "Queensland": [-23.0, 144.0], "Tasmanie": [-42.0, 146.6] }
    };
    const key = s => s.normalize("NFD").replace(/[^a-z0-9]/gi, "").toLowerCase();
    const regions = Object.fromEntries(Object.entries(REGIONS).map(([cc, list]) => [cc, new Map(Object.entries(list).map(([name, at]) => [key(name), at]))]));
    const alias = new Map();
    for (const [name, [, , ...others]] of Object.entries(COUNTRIES)) [name, ...others].forEach(a => alias.set(key(a), name));

    const bands = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("bands").select("id,name,origin").order("name").range(from, from + 999);
        if (error) return $("mapInfo").textContent = "Impossible de charger les groupes.";
        bands.push(...data);
        if (data.length < 1000) break;
    }
    // coordonnées des villes (données GeoNames) ; sans ce fichier, la carte reste au niveau des pays
    const cities = await fetch("villes.json").then(r => r.ok ? r.json() : {}).catch(() => ({}));

    // « Ville, Pays » ou « Ville, Région, Pays » : le lieu le plus précis possible
    function locate(origin, country) {
        const parts = origin.split(",").map(p => p.trim()).filter(Boolean);
        const code = CODES[country];
        parts.pop(); // le pays
        if (!parts.length || !code) return null;
        const [first, second] = parts;
        const region = second && regions[code]?.get(key(second));
        const table = cities[code] || {};
        const exact = region?.[2] && table[key(first) + "|" + region[2]];
        const found = exact || regions[code]?.get(key(first)) || table[key(first)];
        if (found) return { label: parts.join(", "), at: found };
        return region ? { label: second, at: region } : null;
    }

    const groups = new Map(), places = new Map();
    for (const b of bands) {
        const raw = b.origin.split(",").pop().trim();
        const name = alias.get(key(raw)) || (raw ? "Autres : " + raw : "Pays non précisé");
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(b);
        if (!COUNTRIES[name]) continue;
        const spot = locate(b.origin, name);
        const at = spot?.at || COUNTRIES[name];
        const id = at[0] + "," + at[1] + (spot ? "" : ",pays");
        if (!places.has(id)) places.set(id, { at, country: name, label: spot ? `${spot.label}, ${name}` : `${name} (lieu non précisé)`, precise: !!spot, bands: [] });
        places.get(id).bands.push(b);
    }
    const sorted = [...groups].sort((a, b) => b[1].length - a[1].length);
    const precise = [...places.values()].filter(p => p.precise);
    $("mapInfo").textContent = `${bands.length} groupes dans ${sorted.filter(([n]) => COUNTRIES[n]).length} pays, ${precise.length} villes et régions. Zoomez ou cliquez sur un pays.`;

    let map = null;
    function list(title, items) {
        $("mapTitle").textContent = `${title} (${items.length})`;
        $("mapBands").innerHTML = items.map(b => `<li><a href="groupe.html?id=${encodeURIComponent(b.id)}">${esc(b.name)}</a> <span class="muted">${esc(b.origin.split(",").slice(0, -1).join(","))}</span></li>`).join("");
        document.querySelectorAll("#countries button").forEach(c => c.classList.toggle("active", c.dataset.name === title));
    }
    function select(name) {
        list(name, groups.get(name));
        const points = [...places.values()].filter(p => p.country === name).map(p => p.at);
        if (!map || !points.length) return;
        // cadré sur les villes du pays, assez près pour les voir une par une
        const bounds = L.latLngBounds(points.map(p => [p[0], p[1]])).pad(.2);
        map.setView(bounds.getCenter(), Math.min(7, Math.max(4, map.getBoundsZoom(bounds))));
    }
    $("countries").replaceChildren(...sorted.map(([name, all]) => {
        const chip = Object.assign(document.createElement("button"), { type: "button", className: "chip", textContent: `${name} · ${all.length}` });
        chip.dataset.name = name;
        chip.onclick = () => { select(name); $("mapTitle").scrollIntoView({ behavior: "smooth", block: "nearest" }); };
        return chip;
    }));

    // sans la bibliothèque de carte, la liste des pays reste utilisable
    if (!window.L) return $("map").hidden = true;
    map = L.map("map", { minZoom: 1, maxZoom: 12, worldCopyJump: true }).setView([30, 5], 2);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · villes : <a href="https://www.geonames.org">GeoNames</a>' }).addTo(map);
    const color = getComputedStyle(document.body).getPropertyValue("--accent").trim() || "#c8202b";
    const dot = (at, count, label, onClick, dashed) => L.circleMarker([at[0], at[1]], { radius: 6 + Math.sqrt(count) * 2.6, color: "#fff", weight: 1.5, fillColor: color, fillOpacity: dashed ? .45 : .85, dashArray: dashed ? "3 3" : null })
        .bindTooltip(`${esc(label)} : ${count} groupe${count > 1 ? "s" : ""}`).on("click", onClick);

    // vue d'ensemble : un cercle par pays ; en zoomant : un cercle par ville ou région
    const far = L.layerGroup(sorted.filter(([name]) => COUNTRIES[name]).map(([name, all]) => dot(COUNTRIES[name], all.length, name, () => select(name))));
    const near = L.layerGroup([...places.values()].map(p => dot(p.at, p.bands.length, p.label, () => list(p.label, p.bands), !p.precise)));
    const show = () => {
        const layer = map.getZoom() >= 4 ? near : far;
        [far, near].forEach(l => l === layer ? l.addTo(map) : l.remove());
    };
    map.on("zoomend", show);
    show();
})();
