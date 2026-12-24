// Calendrier de l'Avent : la sélection est tirée et figée par la base, la même pour tous
function initAdvent(bands, thumbs, openBand) {
    const $ = id => document.getElementById(id);
    const real = new Date();
    const year = real.getFullYear();
    const button = $("adventBtn");
    button.hidden = real.getMonth() !== 11;

    // seules les cases ouvertes sont gardées dans le navigateur
    const storeKey = "avent2-" + year;
    let opened = [];
    try { opened = JSON.parse(localStorage.getItem(storeKey)) || []; } catch (e) {}
    let days = new Map();

    function draw() {
        $("adventGrid").replaceChildren(...Array.from({ length: 24 }, (_, i) => {
            const number = i + 1;
            const day = days.get(number);
            const band = day && bands.find(b => b.id === day.band_id);
            const open = band && opened.includes(number);
            const door = document.createElement("button");
            door.type = "button";
            door.className = "door" + (open ? " open" : "") + (real.getDate() === number ? " today" : "");
            door.disabled = !band;
            const span = (cls, text) => Object.assign(document.createElement("span"), { className: cls, textContent: text });
            door.append(span("door-day", number));
            if (open) {
                const path = thumbs.get(band.id);
                if (path) door.append(Object.assign(document.createElement("img"), { alt: "", src: db.storage.from("band-media").getPublicUrl(path).data.publicUrl }));
                door.append(span("door-name", band.name), span("door-genre", day.genre));
            } else door.setAttribute("aria-label", band ? `Ouvrir la case ${number}` : `Case ${number}, pas encore disponible`);
            door.onclick = () => {
                if (open) { $("adventCalendar").close(); return openBand(band); }
                opened.push(number);
                try { localStorage.setItem(storeKey, JSON.stringify(opened)); } catch (e) {}
                draw();
            };
            return door;
        }));
    }
    $("adventTitle").textContent = `Calendrier de l'Avent ${year}`;
    button.onclick = async () => {
        draw();
        $("adventCalendar").showModal();
        const { data, error } = await db.rpc("get_advent");
        if (error) { $("adventGrid").textContent = "Le calendrier est indisponible pour l'instant."; return; }
        days = new Map(data.map(d => [d.day, d]));
        draw();
    };
    $("closeAdvent").onclick = () => $("adventCalendar").close();
}
