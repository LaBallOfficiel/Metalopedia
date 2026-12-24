// Clé publique : elle peut être visible, la sécurité est assurée par les règles RLS
const SUPABASE_URL = "https://phgxcvaqluierjuepjpz.supabase.co";
const SUPABASE_KEY = "sb_publishable_5csRz7gmxcYfFqN8B97xTQ_EuvDVP9R";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Empêche le contenu saisi par les membres d'être interprété comme du HTML
const esc = v => String(v ?? "").replace(/[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
