// bottom-nav.js
// Barra di navigazione unica per tutte le pagine (anche la dashboard).
// Richiede config.js e Supabase già caricati. Compare solo da loggata.
// Porta con sé il proprio stile (classi enjoy-nav-*): non dipende da dark-luxury.css.

(function () {

  // ---------- Voci della barra (per cambiarle basta modificare qui) ----------
  // match: altre pagine in cui la voce deve risultare "attiva"
  const NAV_ITEMS = [
    {
      label: "Home",
      href: "index.html",
      match: ["", "index.html"],
      icon: '<path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/>'
    },
    {
      label: "Appuntamenti",
      href: "appuntamenti.html",
      match: ["appuntamenti.html"],
      badge: "appuntamenti",
      icon: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/><path d="M8 15h3v3H8z"/>'
    },
    
    {
      label: "Richiedi",
      href: "prenotazione.html",      
      match: ["prenotazione.html"],
      centrale: true,
      icon: '<path d="M12 5v14M5 12h14"/>'
    },
    {
      label: "Percorso",
      href: "il-mio-percorso.html",
      match: ["il-mio-percorso.html", "percorsi.html", "pacchetti.html"],
      icon: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1L19 14Z"/>'
    },
    {
      label: "Notifiche",
      href: "notifiche.html",
      match: ["notifiche.html"],
      badge: "notifiche",
      icon: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>'
    }
  ];

  // ---------- Stile della barra ----------
  const CSS = `
    #enjoy-nav {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 45;
      display: flex; justify-content: space-around; align-items: flex-end;
      background: #141210; border-top: 1px solid #3a342c;
      padding: 6px 4px calc(8px + env(safe-area-inset-bottom, 0px));
      font-family: inherit;
    }
    #enjoy-nav .enjoy-nav-item {
      width: 20%; display: flex; flex-direction: column; align-items: center; gap: 3px;
      color: #8a8171; text-decoration: none; font-size: 0.62rem; letter-spacing: 0.3px;
      padding-top: 4px; -webkit-tap-highlight-color: transparent;
    }
    #enjoy-nav .enjoy-nav-item.attiva { color: #c9a35a; }
    #enjoy-nav .enjoy-nav-icon { position: relative; display: flex; }
    #enjoy-nav .enjoy-nav-icon svg { width: 23px; height: 23px; }
    #enjoy-nav .enjoy-nav-dot {
      position: absolute; top: -2px; right: -4px; width: 9px; height: 9px;
      border-radius: 50%; border: 2px solid #141210; display: none;
    }
    #enjoy-nav .enjoy-nav-dot.appuntamenti { background: #c9a35a; }
    #enjoy-nav .enjoy-nav-dot.notifiche { background: #c94a3a; }
    #enjoy-nav .enjoy-nav-centrale .enjoy-nav-icon {
      width: 52px; height: 52px; margin-top: -24px; border-radius: 50%;
      background: #c9a35a; color: #141210; border: 3px solid #141210;
      align-items: center; justify-content: center;
      box-shadow: 0 0 0 1px #3a342c;
    }
    #enjoy-nav .enjoy-nav-centrale .enjoy-nav-icon svg { width: 26px; height: 26px; }
    #enjoy-nav .enjoy-nav-centrale { color: #c9a35a; }
    body.has-enjoy-nav { padding-bottom: calc(80px + env(safe-area-inset-bottom, 0px)); }
  `;

  function aggiungiStile() {
    if (document.getElementById("enjoy-nav-style")) return;
    const style = document.createElement("style");
    style.id = "enjoy-nav-style";
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function currentPage() {
    return window.location.pathname.split("/").pop();
  }

  function buildNav() {
    if (document.getElementById("enjoy-nav")) return;

    aggiungiStile();

    const nav = document.createElement("nav");
    nav.id = "enjoy-nav";
    nav.setAttribute("aria-label", "Navigazione principale");

    const page = currentPage();

    nav.innerHTML = NAV_ITEMS.map(item => {
      const attiva = item.match.includes(page);
      const classi = "enjoy-nav-item"
        + (attiva ? " attiva" : "")
        + (item.centrale ? " enjoy-nav-centrale" : "");
      const pallino = item.badge
        ? `<span class="enjoy-nav-dot ${item.badge}" id="enjoyDot-${item.badge}"></span>`
        : "";

      return `
        <a href="${item.href}" class="${classi}" ${attiva ? 'aria-current="page"' : ""}>
          <span class="enjoy-nav-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
                 stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${item.icon}</svg>
            ${pallino}
          </span>
          <span class="enjoy-nav-label">${item.label}</span>
        </a>`;
    }).join("");

    document.body.appendChild(nav);
    document.body.classList.add("has-enjoy-nav");
  }

  // Pallino rosso: notifiche non lette (stessa query di prima, filtrata dalle policy)
  async function aggiornaPallinoNotifiche() {
    const dot = document.getElementById("enjoyDot-notifiche");
    if (!dot) return;
    try {
      const { count, error } = await _supabase
        .from("notifiche_push")
        .select("id", { count: "exact", head: true })
        .eq("letta", false);
      if (error) { console.error("Errore conteggio notifiche:", error); return; }
      dot.style.display = Number(count) > 0 ? "block" : "none";
    } catch (err) {
      console.error("Errore notifiche:", err);
    }
  }

  // Pallino oro: almeno un appuntamento futuro della cliente
  async function aggiornaPallinoAppuntamenti(userId) {
    const dot = document.getElementById("enjoyDot-appuntamenti");
    if (!dot) return;
    try {
      const { count, error } = await _supabase
        .from("bookings")
        .select("id", { count: "exact", head: true })
        .eq("cliente_id", userId)
        .gte("data_ora", new Date().toISOString());
      if (error) { console.error("Errore conteggio appuntamenti:", error); return; }
      dot.style.display = Number(count) > 0 ? "block" : "none";
    } catch (err) {
      console.error("Errore appuntamenti:", err);
    }
  }

  async function initBottomNav() {
    try {
      const { data: { user } } = await _supabase.auth.getUser();
      if (!user) return;
      buildNav();
      aggiornaPallinoNotifiche();
      aggiornaPallinoAppuntamenti(user.id);
    } catch (err) {
      console.error("Errore navigazione:", err);
    }
  }

  document.addEventListener("DOMContentLoaded", initBottomNav);

})();