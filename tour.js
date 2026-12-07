// tour.js
// Motore del tour guidato, uguale per tutte le pagine. File isolato, non tocca altro codice.
// Le liste dei passi e le pagine collegate stanno in tour-passi.js (va caricato PRIMA di questo file).
//
// Come funziona:
// - ogni pagina può avere uno o più tour (es. uno per ogni fase della prenotazione);
// - un tour parte da solo UNA volta, quando la sua zona "quando" diventa visibile,
//   solo da loggata (c'è la barra in basso) e senza altre finestre aperte;
// - "Salta la guida" segna come visti tutti i tour della pagina;
// - pulsante "?" (se attivo per la pagina) o voce di menu id="btnGuidaApp" per rivederlo.
// Per provarlo di nuovo da zero, nella console: localStorage.removeItem('enjoyTour_<nome>')
// (es. enjoyTour_dashboard, enjoyTour_prenotazione-1)
//
// Voce di Joyce: file mp3 nella cartella audio-tour/, nominati <nome-tour>-<numero passo>.mp3
// (il numero è la posizione del passo nella lista di tour-passi.js, contando da 1, anche se qualche passo viene saltato).
// Se un passo ha il campo audio (es. audio: 'dashboard-4'), si usa quel nome: serve quando si toglie o sposta un passo.
// Pulsante "Ascolta Joyce" nella scheda: la scelta resta salvata (enjoyTourVoce). Se un file manca, il tour va avanti in silenzio.

(function () {
    const PREFISSO = 'enjoyTour_';
    const ATTESA_MS = 2000;   // pausa dopo che la zona è comparsa, prima di partire
    const CARTELLA_AUDIO = 'audio-tour/';
    const CHIAVE_VOCE = 'enjoyTourVoce';

    let audio = null;

    function voceAttiva() {
        try { return localStorage.getItem(CHIAVE_VOCE) === '1'; } catch (e) { return false; }
    }
    function salvaVoce(si) {
        try { localStorage.setItem(CHIAVE_VOCE, si ? '1' : '0'); } catch (e) { }
    }
    function fermaAudio() {
        if (audio) {
            try { audio.pause(); } catch (e) { }
            audio = null;
        }
    }
    // Legge il passo corrente. Se il browser blocca l'audio (nessun tocco ancora) o il file manca, non succede nulla.
    function suonaPasso() {
        fermaAudio();
        if (!voceAttiva() || !attivo) return;
        const p = passi[indice];
        if (!p || !p.numero) return;
        const a = new Audio(CARTELLA_AUDIO + (p.audio || (nomeTour + '-' + p.numero)) + '.mp3');
        audio = a;
        a.addEventListener('error', () => { if (audio === a) audio = null; });
        const prova = a.play();
        if (prova && prova.catch) prova.catch(() => { if (audio === a) audio = null; });
    }

    const pagina = window.location.pathname.split('/').pop() || 'index.html';
    const cfg = (window.ENJOY_TOUR_PAGINE || {})[pagina] || null;
    const tourPagina = cfg ? (cfg.tour || []) : [];

    let passi = [];
    let indice = 0;
    let nomeTour = '';
    let attivo = false;
    let el = {};

    // ---------- "Già visto" salvato sul telefono ----------
    // Se la memoria del browser non è disponibile, il tour non parte da solo (niente errori, niente ripetizioni).
    function giaVisto(nome) {
        try { return localStorage.getItem(PREFISSO + nome) === '1'; } catch (e) { return true; }
    }
    function segnaVisto(nome) {
        try { localStorage.setItem(PREFISSO + nome, '1'); } catch (e) { }
    }

    function datiTour(nome) {
        const t = (window.ENJOY_TOUR_PASSI || {})[nome];
        if (!t) return null;
        return Array.isArray(t) ? { quando: null, passi: t } : t;
    }

    // Una zona conta solo se esiste ed è visibile
    function visibile(selettore) {
        if (!selettore) return true;
        const n = document.querySelector(selettore);
        if (!n) return false;
        const r = n.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        const st = getComputedStyle(n);
        return st.display !== 'none' && st.visibility !== 'hidden';
    }

    // ---------- Costruzione e chiusura ----------
    function crea() {
        el.block = document.createElement('div'); el.block.id = 'enjoy-tour-block';
        el.spot = document.createElement('div'); el.spot.id = 'enjoy-tour-spot';
        el.card = document.createElement('div'); el.card.id = 'enjoy-tour-card';
        el.card.setAttribute('role', 'dialog');
        el.card.setAttribute('aria-live', 'polite');
        document.body.appendChild(el.block);
        document.body.appendChild(el.spot);
        document.body.appendChild(el.card);
        window.addEventListener('resize', posiziona);
        window.addEventListener('scroll', posiziona, true);
        document.addEventListener('keydown', tasti);
    }

    function chiudi(saltaTutto) {
        fermaAudio();
        segnaVisto(nomeTour);
        if (saltaTutto) tourPagina.forEach(segnaVisto);
        ['block', 'spot', 'card'].forEach(k => { if (el[k]) el[k].remove(); });
        el = {};
        attivo = false;
        window.removeEventListener('resize', posiziona);
        window.removeEventListener('scroll', posiziona, true);
        document.removeEventListener('keydown', tasti);
    }

    function tasti(e) {
        if (e.key === 'Escape') chiudi(false);
    }

    function bottone(testo, classe, azione) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = classe;
        b.textContent = testo;
        b.addEventListener('click', azione);
        return b;
    }

    // ---------- Mostra il passo corrente ----------
    function mostra() {
        const p = passi[indice];
        const ultimo = indice === passi.length - 1;
        el.card.innerHTML = '';

        const testa = document.createElement('div');
        testa.className = 'enjoy-tour-testa';

        const conta = document.createElement('p');
        conta.className = 'enjoy-tour-conta';
        conta.textContent = (indice + 1) + ' di ' + passi.length;

        // Pulsante voce: accende/spegne Joyce (il tocco permette al browser di far partire l'audio)
        const voce = bottone(voceAttiva() ? '🔊 Voce attiva' : '🔈 Ascolta Joyce',
            'enjoy-tour-voce' + (voceAttiva() ? ' attiva' : ''), () => {
                const accendi = !voceAttiva();
                salvaVoce(accendi);
                voce.textContent = accendi ? '🔊 Voce attiva' : '🔈 Ascolta Joyce';
                voce.classList.toggle('attiva', accendi);
                if (accendi) suonaPasso(); else fermaAudio();
            });
        voce.setAttribute('aria-label', 'Attiva o disattiva la voce della guida');

        testa.appendChild(conta);
        testa.appendChild(voce);

        const titolo = document.createElement('p');
        titolo.className = 'enjoy-tour-titolo';
        titolo.textContent = p.titolo;

        const testo = document.createElement('p');
        testo.className = 'enjoy-tour-testo';
        testo.textContent = p.testo;

        const btns = document.createElement('div');
        btns.className = 'enjoy-tour-btns';
        if (indice > 0) {
            btns.appendChild(bottone('Indietro', 'enjoy-tour-btn', () => { indice--; mostra(); }));
        }
        btns.appendChild(bottone(ultimo ? (p.fine || 'Ho capito') : 'Avanti', 'enjoy-tour-btn primario', () => {
            if (ultimo) { chiudi(false); return; }
            indice++;
            mostra();
        }));

        el.card.appendChild(testa);
        el.card.appendChild(titolo);
        el.card.appendChild(testo);
        el.card.appendChild(btns);
        if (!ultimo) {
            el.card.appendChild(bottone('Salta la guida', 'enjoy-tour-salta', () => chiudi(true)));
        }

        const target = p.target ? document.querySelector(p.target) : null;
        if (target) target.scrollIntoView({ block: 'center' });
        posiziona();
        setTimeout(posiziona, 300); // dopo lo scorrimento

        suonaPasso();
    }

    // ---------- Posizione della zona illuminata e della scheda ----------
    function posiziona() {
        if (!attivo || !el.card) return;
        const p = passi[indice];
        const target = p.target ? document.querySelector(p.target) : null;
        const H = window.innerHeight;

        if (!target) {
            el.spot.className = 'centro';
            el.spot.style.cssText = '';
            el.card.style.top = '50%';
            el.card.style.transform = 'translateY(-50%)';
            return;
        }

        const r = target.getBoundingClientRect();
        const pad = 6;
        el.spot.className = '';
        el.spot.style.left = (r.left - pad) + 'px';
        el.spot.style.top = (r.top - pad) + 'px';
        el.spot.style.width = (r.width + pad * 2) + 'px';
        el.spot.style.height = (r.height + pad * 2) + 'px';

        // Scheda sotto la zona se la zona è in alto, sopra se è in basso
        el.card.style.transform = '';
        const hCard = el.card.offsetHeight;
        let top = (r.top + r.height / 2 > H / 2)
            ? r.top - pad - 14 - hCard
            : r.bottom + pad + 14;
        top = Math.max(12, Math.min(top, H - hCard - 12));
        el.card.style.top = top + 'px';
    }

    // ---------- Avvio ----------
    function avvia(nome, forza) {
        if (attivo || !nome) return;
        const t = datiTour(nome);
        if (!t || !t.passi || t.passi.length === 0) return;
        if (!forza && giaVisto(nome)) return;

        // "numero" = posizione originale del passo (serve per il nome del file audio)
        passi = t.passi
            .map((p, i) => Object.assign({}, p, { numero: i + 1 }))
            .filter(p => visibile(p.target));
        if (passi.length === 0) return;

        nomeTour = nome;
        indice = 0;
        attivo = true;
        crea();
        mostra();
    }

    function altraFinestraAperta() {
        if (document.getElementById('install-app-overlay')) return true;
        const login = document.getElementById('authModal');
        if (login && getComputedStyle(login).display !== 'none') return true;
        const menu = document.getElementById('sideMenu');
        if (menu && menu.classList.contains('open')) return true;
        return (cfg && cfg.attendi ? cfg.attendi : []).some(visibile);
    }

    // Controlla di continuo se è il momento di far partire un tour non ancora visto
    const visibileDa = {};
    let timer = null;

    function controlla() {
        if (tourPagina.every(giaVisto)) { clearInterval(timer); return; }
        if (attivo) return;
        if (!document.getElementById('enjoy-nav')) return;   // solo da loggata
        if (altraFinestraAperta()) return;

        const ora = Date.now();
        for (const nome of tourPagina) {
            if (giaVisto(nome)) continue;
            const t = datiTour(nome);
            if (!t) continue;
            if (t.quando && !visibile(t.quando)) { delete visibileDa[nome]; continue; }
            if (!visibileDa[nome]) { visibileDa[nome] = ora; continue; }
            if (ora - visibileDa[nome] < ATTESA_MS) continue;
            avvia(nome, false);
            return;
        }
    }

    // Il tour della parte di pagina visibile adesso (per il pulsante "?")
    function tourCorrente() {
        for (let i = tourPagina.length - 1; i >= 0; i--) {
            const t = datiTour(tourPagina[i]);
            if (t && (!t.quando || visibile(t.quando))) return tourPagina[i];
        }
        return null;
    }

    function creaPulsanteAiuto() {
        if (document.getElementById('enjoy-tour-aiuto')) return;
        const b = document.createElement('button');
        b.id = 'enjoy-tour-aiuto';
        b.type = 'button';
        b.textContent = '?';
        b.setAttribute('aria-label', 'Guida a questa pagina');
        b.addEventListener('click', () => avvia(tourCorrente(), true));
        document.body.appendChild(b);
    }

    function chiudiMenu() {
        const menu = document.getElementById('sideMenu');
        const ombra = document.getElementById('menuOverlay');
        if (menu) menu.classList.remove('open');
        if (ombra) ombra.classList.remove('open');
    }

    // ---------- Collegamento alla pagina ----------
    document.addEventListener('DOMContentLoaded', () => {
        if (!cfg || tourPagina.length === 0) return;

        const btnGuida = document.getElementById('btnGuidaApp');
        if (btnGuida) {
            btnGuida.addEventListener('click', (e) => {
                e.preventDefault();
                chiudiMenu();
                setTimeout(() => avvia(tourCorrente(), true), 350);
            });
        }

        if (cfg.pulsante) creaPulsanteAiuto();

        timer = setInterval(controlla, 700);
    });

    window.EnjoyTour = { avvia: avvia };
})();