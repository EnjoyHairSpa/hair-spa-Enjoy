/* ==========================================================
   dash-setup.js
   Card "Completa la tua app" della dashboard:
   - riga "Installa l'app" se non è aperta come app installata
   - riga "Attiva le notifiche" se la cliente è loggata e non le ha attive
   La card sparisce quando non c'è più niente da fare.
   Riusa le funzioni di push-notifiche.js senza modificarle.
   File isolato: non tocca install-prompt.js né area-riservata.
   ========================================================== */

(function () {

  const card = document.getElementById('dashSetup');
  if (!card) return;

  const rigaNotifiche = document.getElementById('dashSetupNotifiche');
  const titoloNotifiche = document.getElementById('dashSetupNotificheTitolo');
  const subNotifiche = document.getElementById('dashSetupNotificheSub');
  const btnNotifiche = document.getElementById('btnDashNotifiche');

  const rigaInstalla = document.getElementById('dashSetupInstalla');
  const subInstalla = document.getElementById('dashSetupInstallaSub');
  const btnInstalla = document.getElementById('btnDashInstalla');

  const rigaPromo = document.getElementById('dashSetupPromo');
  const btnPromo = document.getElementById('btnDashPromo');  

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

  // Mostra la card solo se almeno una riga è visibile
  function aggiornaCard() {
    const visibile =
      (rigaNotifiche && rigaNotifiche.style.display !== 'none') ||
      (rigaInstalla && rigaInstalla.style.display !== 'none') ||
      (rigaPromo && rigaPromo.style.display !== 'none');

    card.style.display = visibile ? 'block' : 'none';
  }

  function mostra(riga) { if (riga) { riga.style.display = 'flex'; aggiornaCard(); } }
  function nascondi(riga) { if (riga) { riga.style.display = 'none'; aggiornaCard(); } }

  // ---------- Riga INSTALLA ----------
  let deferredPrompt = null;

  if (!isStandalone && rigaInstalla && btnInstalla) {
    if (isIOS) {
      // iPhone: niente installazione automatica, spieghiamo come fare
      if (subInstalla) subInstalla.textContent = 'Serve anche per ricevere le notifiche';
      btnInstalla.textContent = 'Come';
      btnInstalla.addEventListener('click', () => {
        alert('Per installare l\'app: tocca Condividi (il quadrato con la freccia in su) e poi "Aggiungi alla schermata Home". Poi apri Enjoy dall\'icona.');
      });
      mostra(rigaInstalla);
    } else {
      // Android/PC: la riga compare solo quando il browser offre l'installazione
      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        mostra(rigaInstalla);
      });

      btnInstalla.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (outcome === 'accepted') nascondi(rigaInstalla);
      });

      window.addEventListener('appinstalled', () => nascondi(rigaInstalla));
    }
  }

  // ---------- Riga NOTIFICHE ----------
  function mostraBloccate() {
    if (titoloNotifiche) titoloNotifiche.textContent = 'Notifiche disattivate';
    if (subNotifiche) subNotifiche.textContent = 'Riattivale dalle impostazioni del telefono per non perdere i promemoria';
    if (btnNotifiche) btnNotifiche.style.display = 'none';
    rigaNotifiche.classList.add('bloccata');
    mostra(rigaNotifiche);
  }

  async function preparaNotifiche() {
    if (!rigaNotifiche || !btnNotifiche) return;

    // Push non supportate (es. iPhone da Safari): la riga resta nascosta,
    // ci pensa la riga "Installa l'app"
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;

    // Funzioni di push-notifiche.js: se il file non è caricato, non facciamo nulla
    if (typeof richiediPermessoEIscrivi !== 'function' || typeof avviaSottoscrizionePush !== 'function') return;

    try {
      const { data: { user } } = await _supabase.auth.getUser();
      if (!user) return; // le notifiche si legano alla cliente: solo da loggata

      const registration = await navigator.serviceWorker.register('sw.js');

      if (Notification.permission === 'denied') {
        mostraBloccate();
        return;
      }

      if (Notification.permission === 'granted') {
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) return; // già tutto attivo
      }

      mostra(rigaNotifiche);

      btnNotifiche.addEventListener('click', async () => {
        btnNotifiche.disabled = true;
        btnNotifiche.textContent = '...';

        if (Notification.permission === 'granted') {
          await avviaSottoscrizionePush(_supabase, user.id, registration);
        } else {
          await richiediPermessoEIscrivi(_supabase, user.id, registration);
        }

        // Controlliamo com'è andata
        if (Notification.permission === 'denied') {
          mostraBloccate();
          return;
        }

        const sub = await registration.pushManager.getSubscription();
        if (sub) {
          nascondi(rigaNotifiche);
        } else {
          btnNotifiche.disabled = false;
          btnNotifiche.textContent = 'Attiva';
        }
      });

    } catch (err) {
      console.error('Errore card notifiche:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', preparaNotifiche);

  // ---------- Riga PROMOZIONI RISERVATE ----------
  // Compare solo a chi non ha dato il consenso. Il tocco riapre il popup di consenso.js.
  async function preparaPromo() {
    if (!rigaPromo || !btnPromo) return;
    try {
      const { data: { user } } = await _supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await _supabase
        .from('profiles')
        .select('consenso_marketing')
        .eq('id', user.id)
        .maybeSingle();
      if (error || !data || data.consenso_marketing === true) return;

      mostra(rigaPromo);
      btnPromo.classList.add('bagliore');

      btnPromo.addEventListener('click', () => {
        if (window.EnjoyConsenso && typeof window.EnjoyConsenso.apri === 'function') {
          window.EnjoyConsenso.apri();
        }
      });

      // Detto "Sì" nel popup: la riga sparisce subito
      document.addEventListener('enjoy-consenso-dato', () => nascondi(rigaPromo));
    } catch (err) {
      console.error('Errore riga promozioni:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', preparaPromo);
})();