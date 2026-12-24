// Occasions de l'année : thème par défaut et message. Dates en [mois, jour].
// Aperçu d'une autre date : index.html?date=2026-10-15
(() => {
    const theme = (bg, panel, hover, line, sleeve, muted, accent) =>
        ({ "--bg": bg, "--panel": panel, "--hover": hover, "--line": line, "--sleeve": sleeve, "--text": "#f4ece8", "--muted": muted, "--accent": accent });
    const PINK = theme("#1d0a13", "#321223", "#471a32", "#64284a", "#260e1a", "#d9a6bd", "#e0417f");
    const BLUE = theme("#07111f", "#0f1f38", "#172d4f", "#264473", "#0b182b", "#9db4d6", "#2f7de1");
    const PURPLE = theme("#120a1c", "#211334", "#311c4c", "#472a6c", "#1a0f29", "#b9a2d6", "#8e44c9");
    const GREEN = theme("#08130e", "#10251b", "#183628", "#27523d", "#0c1c14", "#9cc0ac", "#1f9d63");
    const GOLD = theme("#141004", "#261f0a", "#382e10", "#55461a", "#1c1707", "#c9b98a", "#a8820f");
    const ORANGE = theme("#160c04", "#291708", "#3c220c", "#5a3413", "#1e1106", "#cfae90", "#d2600f");
    const RED = theme("#140607", "#270c0f", "#3a1216", "#591c22", "#1c090b", "#c9a0a3", "#d3232f");
    const RAINBOW = "linear-gradient(90deg,#e40303 0 16.6%,#ff8c00 0 33.3%,#ffed00 0 50%,#008026 0 66.6%,#004dff 0 83.3%,#750787 0)";

    // l'ordre compte : une journée précise passe avant le mois qui la contient
    const EVENTS = [
        { id: "cancer", name: "Journée contre le cancer", on: [2, 4], vars: ORANGE, message: "4 février, Journée mondiale contre le cancer. Force à toutes les personnes malades et à leurs proches." },
        { id: "femmes", name: "Droits des femmes", on: [3, 8], vars: PURPLE, message: "8 mars, Journée internationale des droits des femmes. Le metal se fait aussi avec elles, sur scène comme dans la fosse." },
        { id: "marsbleu", name: "Mars bleu", on: [3, 1], to: [3, 31], vars: BLUE, message: "Mars bleu : mois de sensibilisation au cancer colorectal. Le dépistage sauve des vies, parlez-en à un médecin." },
        { id: "autisme", name: "Autisme", on: [4, 2], vars: BLUE, message: "2 avril, Journée mondiale de sensibilisation à l'autisme. Le pit et les concerts doivent être accueillants pour tout le monde." },
        { id: "mai", name: "Santé mentale", on: [5, 1], to: [5, 31], vars: GREEN, message: "Mai, mois de la santé mentale. Aller mal n'est pas une faiblesse : parlez-en à quelqu'un." },
        { id: "musique", name: "Fête de la musique", on: [6, 21], vars: RED, stripe: RAINBOW, message: "21 juin, Fête de la musique. Montez le son et découvrez un groupe !" },
        { id: "fiertes", name: "Mois des fiertés", on: [6, 1], to: [6, 30], vars: PURPLE, stripe: RAINBOW, message: "Juin, mois des fiertés. Soutien aux personnes LGBT+ : le metal est à tout le monde." },
        { id: "nationale", name: "14 juillet", on: [7, 14], vars: BLUE, stripe: "linear-gradient(90deg,#0055a4 0 33.3%,#fff 0 66.6%,#ef4135 0)", message: "Bon 14 juillet ! L'occasion d'écouter la scène metal française." },
        { id: "jaune", name: "Prévention du suicide", on: [9, 10], vars: GOLD, message: "10 septembre, Journée mondiale de prévention du suicide. Vous n'êtes pas seul : en France, le 3114 répond gratuitement, 24 h/24." },
        { id: "septembreor", name: "Septembre en or", on: [9, 1], to: [9, 30], vars: GOLD, message: "Septembre en or : soutien aux enfants atteints de cancer et à leurs familles." },
        { id: "psy", name: "Santé mentale", on: [10, 10], vars: GREEN, message: "10 octobre, Journée mondiale de la santé mentale. Prenez soin de vous et de vos proches." },
        { id: "halloween", name: "Halloween", on: [10, 31], vars: ORANGE, message: "Joyeux Halloween ! La nuit idéale pour du black metal." },
        { id: "octobrerose", name: "Octobre rose", on: [10, 1], to: [10, 31], vars: PINK, message: "Octobre rose : soutien à toutes les personnes touchées par le cancer du sein. Le dépistage sauve des vies." },
        { id: "armistice", name: "11 novembre", on: [11, 11], vars: BLUE, message: "11 novembre : en mémoire des victimes de la guerre." },
        { id: "violences", name: "Violences faites aux femmes", on: [11, 25], vars: ORANGE, message: "25 novembre, Journée contre les violences faites aux femmes. En France, le 3919 écoute et oriente, gratuitement et anonymement." },
        { id: "movember", name: "Movember", on: [11, 1], to: [11, 30], vars: BLUE, message: "Movember : parlons de la santé des hommes, cancers de la prostate et des testicules, santé mentale." },
        { id: "sida", name: "Lutte contre le sida", on: [12, 1], vars: RED, message: "1er décembre, Journée mondiale de lutte contre le sida. Soutien aux personnes qui vivent avec le VIH." },
        { id: "noel", name: "Noël", on: [12, 2], to: [12, 24], className: "theme-noel", message: "Le calendrier de l'Avent est ouvert : un groupe à découvrir chaque jour." }
    ];

    const asked = new URLSearchParams(location.search).get("date");
    const now = asked && !isNaN(new Date(asked + "T12:00")) ? new Date(asked + "T12:00") : new Date();
    const value = (now.getMonth() + 1) * 100 + now.getDate();
    const key = ([m, d]) => m * 100 + d;
    const event = EVENTS.find(e => value >= key(e.on) && value <= key(e.to || e.on));
    window.EVENT = event ? { ...event, key: `${event.id}-${now.getFullYear()}` } : null;
    if (!event) return;

    // message en haut de la page, qu'on peut fermer pour cette année
    const host = document.querySelector("main, .detail-page");
    let closed = null;
    try { closed = localStorage.getItem("banner"); } catch (e) {}
    if (host && closed !== window.EVENT.key) {
        const banner = document.createElement("div");
        banner.className = "event-banner";
        const text = document.createElement("p");
        text.textContent = event.message;
        const close = Object.assign(document.createElement("button"), { type: "button", textContent: "✕" });
        close.setAttribute("aria-label", "Fermer le message");
        close.onclick = () => {
            banner.remove();
            try { localStorage.setItem("banner", window.EVENT.key); } catch (e) {}
        };
        banner.append(text, close);
        host.prepend(banner);
    }
    if (event.stripe) {
        document.documentElement.style.setProperty("--stripe", event.stripe);
        document.documentElement.classList.add("has-stripe");
    }
})();
