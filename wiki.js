// Pré-remplit le formulaire d'un groupe avec Wikidata / Wikipédia (gratuit, sans clé)
(() => {
    const $ = id => document.getElementById(id);
    const say = text => { $("wikiMsg").textContent = text; };

    async function api(params) {
        const url = "https://www.wikidata.org/w/api.php?" + new URLSearchParams({ format: "json", origin: "*", ...params });
        const res = await fetch(url);
        if (!res.ok) throw new Error("Wikipédia ne répond pas");
        return res.json();
    }
    async function entities(ids, props) {
        const all = {};
        for (let i = 0; i < ids.length; i += 50) {
            const data = await api({ action: "wbgetentities", ids: ids.slice(i, i + 50).join("|"), props, languages: "fr|en|mul" });
            Object.assign(all, data.entities);
        }
        return all;
    }
    // valeurs d'une propriété : les valeurs "préférées" d'abord, jamais les obsolètes
    const claims = (e, p) => {
        const list = (e.claims?.[p] || []).filter(c => c.rank !== "deprecated" && c.mainsnak.datavalue);
        const best = list.filter(c => c.rank === "preferred");
        return best.length ? best : list;
    };
    const value = c => c.mainsnak.datavalue.value;
    const label = (e, langs = ["fr", "en", "mul"]) => langs.map(l => e?.labels?.[l]?.value).find(Boolean) || "";
    const year = e => Number(claims(e, "P571").map(c => value(c).time.slice(1, 5))[0]) || null;
    const countries = { "États-Unis": "USA" };
    const title = s => s.replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase());

    async function search(name) {
        const found = await api({ action: "wbsearchentities", search: name, language: "fr", uselang: "fr", type: "item", limit: "12" });
        if (!found.search.length) return [];
        const all = await entities(found.search.map(r => r.id), "claims|labels|sitelinks");
        // on garde les groupes : un genre musical, et pas une personne
        return found.search
            .map(r => ({ e: all[r.id], description: r.description || "", name: r.label || name }))
            .filter(({ e }) => claims(e, "P136").length && !claims(e, "P31").some(c => value(c).id === "Q5")
                && (claims(e, "P571").length || claims(e, "P740").length || claims(e, "P527").length));
    }

    async function read(e) {
        const ids = p => claims(e, p).map(c => value(c).id).filter(Boolean);
        const genreIds = ids("P136").slice(0, 4);
        const placeIds = ids("P740").slice(0, 1), countryIds = ids("P495").slice(0, 1);
        const memberIds = claims(e, "P527").filter(c => !c.qualifiers?.P582).map(c => value(c).id).filter(Boolean).slice(0, 20);
        const names = await entities([...new Set([...genreIds, ...placeIds, ...countryIds, ...memberIds])], "labels|claims");

        const place = names[placeIds[0]];
        let country = label(names[countryIds[0]]);
        if (!country && place) {
            const id = claims(place, "P17").map(c => value(c).id)[0];
            if (id) country = label((await entities([id], "labels"))[id]);
        }
        country = countries[country] || country;

        let anecdote = "";
        const page = e.sitelinks?.frwiki?.title;
        if (page) {
            const res = await fetch("https://fr.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(page));
            if (res.ok) {
                const sentences = ((await res.json()).extract || "").split(/(?<=[.!?])\s+(?=\p{Lu})/u);
                anecdote = sentences.slice(0, 2).join(" ");
                if (anecdote) anecdote = anecdote.slice(0, 1900) + " (Source : Wikipédia)";
            }
        }
        const end = claims(e, "P576").map(c => value(c).time.slice(1, 5))[0];
        return {
            fOrigin: [label(place), country].filter(Boolean).join(", "),
            fYear: year(e) || "",
            fYearEnd: end || "",
            fGenres: genreIds.map(id => title(label(names[id], ["en", "mul", "fr"]))).filter(Boolean).join(", "),
            fMembers: memberIds.map(id => label(names[id])).filter(Boolean).join(", "),
            fAnecdote: anecdote
        };
    }

    async function apply(item) {
        $("wikiChoices").replaceChildren();
        say("Lecture de la fiche…");
        const data = await read(item.e);
        const replace = $("wikiReplace").checked;
        let filled = 0;
        for (const [id, text] of Object.entries(data)) {
            if (text && (replace || !$(id).value.trim())) { $(id).value = text; filled++; }
        }
        say(filled ? `${filled} champ(s) rempli(s). Vérifiez avant d'enregistrer : Wikipédia peut être incomplet ou pas à jour.`
            : "Rien à ajouter. Cochez « remplacer » pour écraser les champs déjà remplis.");
    }

    const guard = fn => async (...args) => {
        $("wikiBtn").disabled = true;
        try { await fn(...args); } catch (err) { say("Recherche impossible : " + err.message); }
        $("wikiBtn").disabled = false;
    };

    $("wikiBtn").onclick = guard(async () => {
        const name = $("fName").value.trim();
        $("wikiChoices").replaceChildren();
        if (!name) return say("Saisissez d'abord le nom du groupe.");
        say("Recherche…");
        const results = await search(name);
        if (!results.length) return say("Aucun groupe de ce nom trouvé.");
        say("Choisissez le bon groupe :");
        $("wikiChoices").replaceChildren(...results.slice(0, 5).map(item => {
            const li = document.createElement("li"), button = document.createElement("button");
            button.type = "button";
            button.textContent = item.description ? `${item.name} : ${item.description}` : item.name;
            button.onclick = guard(() => apply(item));
            li.append(button);
            return li;
        }));
    });

    // la fenêtre repart vide à chaque ouverture
    $("bandDialog").addEventListener("close", () => { $("wikiChoices").replaceChildren(); say(""); $("wikiReplace").checked = false; });
})();
