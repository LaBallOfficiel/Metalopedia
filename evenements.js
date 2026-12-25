// Occasions de l'année : thème par défaut et message. Dates en [mois, jour].
// Aperçu d'une autre date : index.html?date=2026-10-15
(() => {
    // l'ordre compte : une journée précise passe avant le mois qui la contient
    const EVENTS = [
        { id: "cancer", name: "Journée contre le cancer", on: [2, 4], message: "4 février, Journée mondiale contre le cancer. Force à toutes les personnes malades et à leurs proches." },
        { id: "femmes", name: "Droits des femmes", on: [3, 8], message: "8 mars, Journée internationale des droits des femmes. Le metal se fait aussi avec elles, sur scène comme dans la fosse." },
        { id: "marsbleu", name: "Mars bleu", on: [3, 1], to: [3, 31], message: "Mars bleu : mois de sensibilisation au cancer colorectal. Le dépistage sauve des vies, parlez-en à un médecin." },
        { id: "autisme", name: "Autisme", on: [4, 2], message: "2 avril, Journée mondiale de sensibilisation à l'autisme. Le pit et les concerts doivent être accueillants pour tout le monde." },
        { id: "mai", name: "Santé mentale", on: [5, 1], to: [5, 31], message: "Mai, mois de la santé mentale. Aller mal n'est pas une faiblesse : parlez-en à quelqu'un." },
        { id: "musique", name: "Fête de la musique", on: [6, 21], skin: "fiertes", message: "21 juin, Fête de la musique. Montez le son et découvrez un groupe !" },
        { id: "fiertes", name: "Mois des fiertés", on: [6, 1], to: [6, 30], message: "Juin, mois des fiertés. Soutien aux personnes LGBT+ : le metal est à tout le monde." },
        { id: "stranger-serie", name: "Anniversaire de Stranger Things", on: [7, 15], className: "theme-stranger", message: "15 juillet 2016 : Stranger Things arrivait sur Netflix. Joyeux anniversaire à la série !" },
        { id: "nationale", name: "14 juillet", on: [7, 14], message: "Bon 14 juillet ! L'occasion d'écouter la scène metal française." },
        { id: "jaune", name: "Prévention du suicide", on: [9, 10], message: "10 septembre, Journée mondiale de prévention du suicide. Vous n'êtes pas seul : en France, le 3114 répond gratuitement, 24 h/24." },
        { id: "septembreor", name: "Septembre en or", on: [9, 1], to: [9, 30], message: "Septembre en or : soutien aux enfants atteints de cancer et à leurs familles." },
        { id: "psy", name: "Santé mentale", on: [10, 10], message: "10 octobre, Journée mondiale de la santé mentale. Prenez soin de vous et de vos proches." },
        { id: "halloween", name: "Halloween", on: [10, 31], message: "Joyeux Halloween ! La nuit idéale pour du black metal." },
        { id: "octobrerose", name: "Octobre rose", on: [10, 1], to: [10, 31], message: "Octobre rose : soutien à toutes les personnes touchées par le cancer du sein. Le dépistage sauve des vies." },
        { id: "stranger-day", name: "Stranger Things Day", on: [11, 6], className: "theme-stranger", message: "6 novembre, Stranger Things Day : en 1983, Will Byers disparaissait à Hawkins." },
        { id: "arcane", name: "Anniversaire d'Arcane", on: [11, 7], message: "7 novembre 2021 : Arcane arrivait sur Netflix en France. De Piltover à Zaun, joyeux anniversaire à la série !" },
        { id: "armistice", name: "11 novembre", on: [11, 11], message: "11 novembre : en mémoire des victimes de la guerre." },
        { id: "violences", name: "Violences faites aux femmes", on: [11, 25], message: "25 novembre, Journée contre les violences faites aux femmes. En France, le 3919 écoute et oriente, gratuitement et anonymement." },
        { id: "movember", name: "Movember", on: [11, 1], to: [11, 30], message: "Movember : parlons de la santé des hommes, cancers de la prostate et des testicules, santé mentale." },
        { id: "sida", name: "Lutte contre le sida", on: [12, 1], message: "1er décembre, Journée mondiale de lutte contre le sida. Soutien aux personnes qui vivent avec le VIH." },
        { id: "noel", name: "Noël", on: [12, 2], to: [12, 24], className: "theme-noel", message: "Le calendrier de l'Avent est ouvert : un groupe à découvrir chaque jour." }
    ];

    const asked = new URLSearchParams(location.search).get("date");
    const now = asked && !isNaN(new Date(asked + "T12:00")) ? new Date(asked + "T12:00") : new Date();
    window.TODAY = now; // date affichée : la vraie, ou celle de l'aperçu ?date=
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
})();
