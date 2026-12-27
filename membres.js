// Connexion, ajout / modification de groupes et import JSON
(() => {
    const $ = id => document.getElementById(id);
    const here = new URL("./", location.href).href; // retour à l'accueil après connexion
    const say = (id, text) => { $(id).textContent = text; };
    const list = v => v.split(",").map(s => s.trim()).filter(Boolean);
    let editing = null; // fiche en cours de modification (null = nouveau groupe)

    // ---------- Connexion ----------
    db.auth.onAuthStateChange((event, session) => {
        // classe posée sur <html> : les thèmes remplacent les classes de <body>
        document.documentElement.classList.toggle("connected", !!session);
        if (session) $("authDialog").close();
        if (event === "PASSWORD_RECOVERY") setTimeout(async () => {
            const password = prompt("Nouveau mot de passe (6 caractères minimum) :");
            if (!password) return;
            const { error } = await db.auth.updateUser({ password });
            alert(error ? error.message : "Mot de passe modifié.");
        });
    });

    $("loginBtn").onclick = () => { say("authMsg", ""); $("authDialog").showModal(); };
    $("logoutBtn").onclick = () => db.auth.signOut();

    $("authForm").onsubmit = async e => {
        e.preventDefault();
        const creds = { email: $("email").value, password: $("password").value };
        const signup = e.submitter.value === "signup";
        const { data, error } = signup
            ? await db.auth.signUp({ ...creds, options: { emailRedirectTo: here } })
            : await db.auth.signInWithPassword(creds);
        if (error) say("authMsg", error.message);
        else if (signup && !data.session) say("authMsg", "Vérifiez vos e-mails pour confirmer le compte.");
    };

    document.querySelectorAll("[data-provider]").forEach(btn => btn.onclick = async () => {
        const { error } = await db.auth.signInWithOAuth({
            provider: btn.dataset.provider, options: { redirectTo: here }
        });
        if (error) say("authMsg", error.message);
    });

    $("forgotBtn").onclick = async () => {
        if (!$("email").value) return say("authMsg", "Saisissez d'abord votre e-mail.");
        const { error } = await db.auth.resetPasswordForEmail($("email").value, { redirectTo: here });
        say("authMsg", error ? error.message : "E-mail de réinitialisation envoyé.");
    };

    // ---------- Ajout et modification ----------
    function openForm(band) {
        editing = band;
        $("bandForm").reset();
        say("bandMsg", "");
        say("bandTitle", band ? "Modifier le groupe" : "Ajouter un groupe");
        if (band) {
            $("fName").value = band.name;
            $("fOrigin").value = band.origin;
            $("fYear").value = band.year ?? "";
            $("fYearEnd").value = band.year_end ?? "";
            $("fGenres").value = band.genres.join(", ");
            $("fMembers").value = band.members.join(", ");
            $("fAnecdote").value = band.anecdote;
        }
        $("bandDialog").showModal();
    }

    $("addBtn").onclick = () => openForm(null);

    // en phase de capture, pour ne pas replier la fiche en même temps
    document.addEventListener("click", async e => {
        const btn = e.target.closest(".edit-btn");
        if (!btn) return;
        e.stopPropagation();
        const { data, error } = await db.from("bands").select("*").eq("id", btn.dataset.id).single();
        if (error) return alert(error.message);
        openForm(data);
    }, true);

    $("bandForm").onsubmit = async e => {
        e.preventDefault();
        const row = {
            name: $("fName").value.trim(),
            origin: $("fOrigin").value.trim(),
            year: $("fYear").value ? Number($("fYear").value) : null,
            year_end: $("fYearEnd").value ? Number($("fYearEnd").value) : null,
            genres: list($("fGenres").value),
            members: list($("fMembers").value),
            anecdote: $("fAnecdote").value.trim()
        };
        $("saveBtn").disabled = true;
        // updated_at : évite d'écraser la modification d'un autre membre
        const { data, error } = editing
            ? await db.from("bands").update(row).eq("id", editing.id).eq("updated_at", editing.updated_at).select()
            : await db.from("bands").insert(row).select();
        $("saveBtn").disabled = false;
        if (error) return say("bandMsg", error.message.startsWith("DOUBLON") ? error.message + " Si c'est un autre groupe, précisez le pays, l'année et les membres." : error.code === "23505" && !error.message.startsWith("DOUBLON") ? "Ce groupe existe déjà." : error.message);
        if (!data.length) return say("bandMsg", "Quelqu'un a modifié cette fiche entre-temps. Fermez puis rouvrez-la.");
        location.reload();
    };

    // ---------- Import JSON ----------
    $("importBtn").onclick = () => $("importFile").click();
    $("importFile").onchange = async e => {
        const file = e.target.files[0];
        e.target.value = "";
        if (!file) return;
        let bands;
        try {
            bands = JSON.parse(await file.text());
            if (!Array.isArray(bands)) bands = [bands];
        } catch {
            return alert("Ce fichier n'est pas un JSON valide.");
        }
        if (!confirm(`Importer ${bands.length} groupe(s) ?`)) return;
        let added = 0, skipped = 0, done = 0;
        const errors = [];
        const progress = Object.assign(document.createElement("dialog"), { className: "import-progress" });
        progress.oncancel = ev => ev.preventDefault(); // Échap ne doit pas masquer un import en cours
        document.body.append(progress);
        const show = () => { progress.textContent = `Import en cours… ${done}/${bands.length}. Gardez la page ouverte.`; };
        show();
        progress.showModal();
        // petits paquets : la base coupe une requête trop longue. Si un paquet est encore trop lourd, on le coupe en deux.
        async function send(batch) {
            const { data, error } = await db.rpc("import_bands", { payload: batch });
            if (error?.code === "57014" && batch.length > 1) {
                const half = Math.ceil(batch.length / 2);
                return await send(batch.slice(0, half)) && await send(batch.slice(half));
            }
            if (error) { errors.push(error.message); return false; }
            added += data.added;
            skipped += data.skipped.length;
            errors.push(...data.errors);
            done += batch.length;
            show();
            return true;
        }
        try {
            for (let i = 0; i < bands.length; i += 25) if (!await send(bands.slice(i, i + 25))) break;
        } catch (err) {
            errors.push(err.message);
        } finally {
            progress.remove();
        }
        alert(`Ajoutés : ${added}\nDéjà présents : ${skipped}\nErreurs : ${errors.length}`
            + (done < bands.length ? `\nNon traités : ${bands.length - done} (relancez l'import du même fichier)` : "")
            + (errors.length ? "\n\n" + errors.slice(0, 8).join("\n") : ""));
        if (added) location.reload();
    };

    document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => b.closest("dialog").close());
})();
