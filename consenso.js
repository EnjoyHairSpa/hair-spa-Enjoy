// consenso.js
// Finestra elegante (dal basso) che chiede UNA volta alle clienti già registrate
// se vogliono ricevere promozioni, novità e promemoria (consenso marketing).
// File isolato: si carica solo in index.html, non tocca altro codice.
//
// Compare solo se:
// - la cliente è loggata;
// - consenso_marketing non è true, e consenso_chiesto_at è vuoto (mai chiesto)
//   oppure più vecchio di GIORNI_TRA_RICHIESTE (chi ha detto "Non ora" la rivede dopo 90 giorni);
// - non ci sono altre finestre aperte (installazione, login, menu, guida di Joyce).
// La risposta si salva con la funzione Supabase imposta_consenso(p_consenso),
// che scrive consenso_marketing, data_consenso (data della scelta) e consenso_chiesto_at.
// La guida di Joyce aspetta questa finestra: in tour-passi.js, per index.html, attendi: ['#enjoy-consenso'].
//
// Per riprovarla da zero (SQL Editor):
//   update profiles set consenso_chiesto_at = null, consenso_marketing = false where email = '...';

(function () {
    const ID = 'enjoy-consenso';
    // Chi ha risposto "Non ora" rivede la domanda dopo questi giorni (mai a ogni apertura)
    const GIORNI_TRA_RICHIESTE = 90;
    function stile() {
        if (document.getElementById(ID + '-stile')) return;
        const s = document.createElement('style');
        s.id = ID + '-stile';
        s.textContent = `
#${ID}{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6);opacity:0;transition:opacity .35s ease}
#${ID}.aperta{opacity:1}
#${ID} .ec-foglio{width:100%;max-width:520px;background:#141210;border-top:1px solid rgba(197,160,89,.55);border-radius:22px 22px 0 0;padding:14px 24px calc(26px + env(safe-area-inset-bottom));text-align:center;transform:translateY(100%);transition:transform .45s cubic-bezier(.2,.8,.2,1);box-sizing:border-box}
#${ID}.aperta .ec-foglio{transform:none}
#${ID} .ec-maniglia{width:40px;height:4px;border-radius:2px;background:#3a3226;margin:0 auto 16px}
#${ID} .ec-stella{color:#c5a059;font-size:1.4rem}
#${ID} .ec-titolo{color:#f3ebdd;font-size:1.3rem;margin:6px 0 0;font-weight:300;letter-spacing:.5px}
#${ID} .ec-testo{color:#b8ad9c;font-size:.86rem;line-height:1.55;margin:10px 0 0}
#${ID} .ec-si{display:block;width:100%;margin-top:20px;background:#c5a059;color:#1a1410;border:none;border-radius:30px;padding:14px;font-size:.82rem;letter-spacing:2px;cursor:pointer}
#${ID} .ec-no{display:block;width:100%;margin-top:10px;background:none;border:none;color:#8a8070;font-size:.86rem;font-style:italic;padding:8px;cursor:pointer}
#${ID} .ec-nota{color:#6a6256;font-size:.72rem;font-style:italic;margin:10px 0 0}
#${ID} button:disabled{opacity:.6}`;
        document.head.appendChild(s);
    }

    // Stesse finestre che controlla tour.js, più la guida stessa
    function altraFinestraAperta() {
        if (document.getElementById('install-app-overlay')) return true;
        if (document.getElementById('enjoy-tour-block')) return true;
        const login = document.getElementById('authModal');
        if (login && getComputedStyle(login).display !== 'none') return true;
        const menu = document.getElementById('sideMenu');
        if (menu && menu.classList.contains('open')) return true;
        return false;
    }

    function chiudi(box) {
        box.classList.remove('aperta');
        setTimeout(() => box.remove(), 450);
    }

    function mostra() {
        if (document.getElementById(ID)) return;
        stile();

        const box = document.createElement('div');
        box.id = ID;
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-labelledby', ID + '-titolo');
        box.innerHTML = `
<div class="ec-foglio">
  <div class="ec-maniglia"></div>
  <div class="ec-stella">&#10022;</div>
  <p class="ec-titolo" id="${ID}-titolo">Vuoi essere tra le prime?</p>
  <p class="ec-testo">Promozioni riservate, novità del salone e il promemoria del tuo prossimo rituale, via WhatsApp, email o notifica.</p>
  <button type="button" class="ec-si">SÌ, VOGLIO</button>
  <button type="button" class="ec-no">Non ora</button>
  <p class="ec-nota">Puoi cambiare idea quando vuoi</p>
</div>`;
        document.body.appendChild(box);
        requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('aperta')));

        const si = box.querySelector('.ec-si');
        const no = box.querySelector('.ec-no');

        async function rispondi(scelta) {
            si.disabled = true; no.disabled = true;
            let ok = false;
            try {
                const { error } = await _supabase.rpc('imposta_consenso', { p_consenso: scelta });
                if (error) throw error;
                ok = true;
            } catch (e) {
                // Se il salvataggio non riesce, chiudiamo comunque: la finestra ricomparirà al prossimo accesso
                console.error('Errore salvataggio consenso:', e);
            }
            if (ok && scelta) {
                document.dispatchEvent(new CustomEvent('enjoy-consenso-dato'));   // la riga in home sparisce                
                box.querySelector('.ec-foglio').innerHTML =
                    '<div class="ec-stella">&#10022;</div><p class="ec-titolo">Grazie!</p>' +
                    '<p class="ec-testo">Sarai tra le prime a scoprire le nostre novità.</p>';
                setTimeout(() => chiudi(box), 1600);
            } else {
                chiudi(box);
            }
        }

        si.addEventListener('click', () => rispondi(true));
        no.addEventListener('click', () => rispondi(false));
    }

    // La riga "Promozioni riservate" della home può riaprire il popup con un tocco
    window.EnjoyConsenso = { apri: mostra };

    async function daChiedere() {        
        try {
            if (typeof _supabase === 'undefined') return false;
            const { data: { session } } = await _supabase.auth.getSession();
            if (!session) return false;

            const { data, error } = await _supabase
                .from('profiles')
                .select('consenso_marketing, consenso_chiesto_at')
                .eq('id', session.user.id)
                .maybeSingle();
            if (error || !data) return false;
            if (data.consenso_marketing === true) return false;   // consenso già dato: mai più
            if (!data.consenso_chiesto_at) return true;            // mai chiesto
            const giorni = (Date.now() - new Date(data.consenso_chiesto_at).getTime()) / 86400000;
            return giorni >= GIORNI_TRA_RICHIESTE;                 // chiesto più di 90 giorni fa
        } catch (e) {
            console.error('Errore controllo consenso:', e);
            return false;
        }
        }

    document.addEventListener('DOMContentLoaded', async () => {
        if (!(await daChiedere())) return;
        // Aspetta che non ci siano altre finestre aperte, poi mostra
        const timer = setInterval(() => {
            if (altraFinestraAperta()) return;
            clearInterval(timer);
            mostra();
        }, 300);
    });
})();