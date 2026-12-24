// Calendrier de l'Avent : 24 groupes peu connus, un genre différent par jour, nouveaux chaque année
function initAdvent(bands, thumbs, openBand) {
    // groupes trop connus pour une découverte
    const famous = new Set(("Black Sabbath|Metallica|Slipknot|Iron Maiden|Judas Priest|Megadeth|Slayer|Pantera|Opeth|Gojira|Meshuggah|Mayhem|Burzum|Emperor|Cannibal Corpse|Death|Morbid Angel|Behemoth|Amon Amarth|Arch Enemy|Lamb of God|Mastodon|Tool|Dream Theater|System of a Down|Korn|Limp Bizkit|Deftones|Rammstein|Nine Inch Nails|Ministry|Nightwish|Epica|Within Temptation|DragonForce|Helloween|Blind Guardian|Sabaton|Cradle of Filth|Dimmu Borgir|Darkthrone|Immortal|Bathory|Venom|Motörhead|Anthrax|Testament|Kreator|Bullet for My Valentine|Ghost|Avenged Sevenfold|Trivium|Babymetal|Bring Me The Horizon|Parkway Drive|Killswitch Engage|Architects|Sepultura|Soulfly|Machine Head|Children of Bodom|In Flames|Accept|Saxon|Type O Negative|Evanescence|Halestorm|A Day to Remember|Bad Omens|Electric Callboy|Falling In Reverse|Five Finger Death Punch|I Prevail|Linkin Park|Marilyn Manson|Sleep Token|Skillet|Stone Sour|Slaughter to Prevail|Spiritbox|Jinjer|Lorna Shore|Motionless In White|Ice Nine Kills|The Pretty Reckless|Poppy").toLowerCase().split("|"));

    const $ = id => document.getElementById(id);
    const real = new Date();
    const year = real.getFullYear();
    const december = real.getMonth() === 11;
    const button = $("adventBtn");
    button.hidden = !december;

    // mélange reproductible : tout le monde voit le même calendrier
    function hash(text) {
        let h = 2166136261;
        for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
        h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
        return (h ^ (h >>> 13)) >>> 0;
    }
    const pool = bands.filter(b => !famous.has(b.name.toLowerCase()));
    const genres = [...new Set(pool.flatMap(b => b.genre))];

    function pick(y, previous) {
        const used = new Set(), days = [];
        const order = [...genres].sort((a, b) => hash(y + a) - hash(y + b));
        // 2e et 3e passages seulement s'il n'y a pas assez de genres différents
        for (let pass = 0; pass < 3 && days.length < 24; pass++) {
            for (const genre of order) {
                if (days.length === 24) break;
                const band = pool.filter(b => b.genre.includes(genre) && !used.has(b.id) && !previous.has(b.id))
                    .sort((a, b) => hash(y + a.id) - hash(y + b.id))[0];
                if (band) { used.add(band.id); days.push({ band, genre }); }
            }
        }
        return days;
    }
    let days = [], previous = new Set();
    for (let y = 2026; y <= year; y++) {
        days = pick(y, previous);
        previous = new Set(days.map(d => d.band.id));
    }

    // une case ouverte garde son groupe, même si la base change en cours de mois
    const storeKey = "avent-" + year;
    let opened = {};
    try { opened = JSON.parse(localStorage.getItem(storeKey)) || {}; } catch (e) {}

    function draw() {
        $("adventGrid").replaceChildren(...days.map((day, i) => {
            const number = i + 1;
            const saved = opened[number] && bands.find(b => b.id === opened[number].id);
            const band = saved || day.band, genre = saved ? opened[number].genre : day.genre;
            const available = december && real.getDate() >= number;
            const door = document.createElement("button");
            door.type = "button";
            door.className = "door" + (saved ? " open" : "") + (december && real.getDate() === number ? " today" : "");
            door.disabled = !available;
            const span = (cls, text) => Object.assign(document.createElement("span"), { className: cls, textContent: text });
            door.append(span("door-day", number));
            if (saved) {
                const path = thumbs.get(band.id);
                if (path) {
                    const img = Object.assign(document.createElement("img"), { alt: "", src: db.storage.from("band-media").getPublicUrl(path).data.publicUrl });
                    door.append(img);
                }
                door.append(span("door-name", band.name), span("door-genre", genre));
            } else door.setAttribute("aria-label", available ? `Ouvrir la case ${number}` : `Case ${number}, pas encore disponible`);
            door.onclick = () => {
                if (saved) { $("adventCalendar").close(); return openBand(band); }
                opened[number] = { id: band.id, genre };
                try { localStorage.setItem(storeKey, JSON.stringify(opened)); } catch (e) {}
                draw();
            };
            return door;
        }));
    }
    $("adventTitle").textContent = `Calendrier de l'Avent ${year}`;
    button.onclick = () => { draw(); $("adventCalendar").showModal(); };
    $("closeAdvent").onclick = () => $("adventCalendar").close();
}
