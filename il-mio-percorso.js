// il-mio-percorso.js
// Pagina "Il mio percorso": proposta da confermare, percorso in corso,
// invito a iniziare (se non c'è nulla), schede Completati e Le mie richieste.

// Pagine a cui portano i pulsanti. Se i nomi dei tuoi file sono diversi, cambiali qui.
const PAGINA_PRENOTAZIONE = 'prenotazione.html';
const PAGINA_PACCHETTI = 'pacchetti.html';
const PAGINA_RICHIESTA = 'percorsi.html';
// Fino a quanti puntini mostrare per un servizio: oltre, si usa una barretta con "3 su 8"
const MAX_PUNTINI = 6;

document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) {
        window.location.href = "index.html?auth=required";
        return;
    }

    await caricaTutto(session.user.id);
});

// ---------------------------------------------------------------
// Utilità
// ---------------------------------------------------------------

// Evita che un testo con < o " rompa la pagina
function esc(valore) {
    return String(valore ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

// "2026-12-30" (o con orario) -> data locale a mezzanotte, senza slittamenti di fuso
function parseGiorno(valore) {
    if (!valore) return null;
    const p = String(valore).slice(0, 10).split('-');
    if (p.length !== 3) return null;
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function formatData(valore) {
    const d = parseGiorno(valore);
    return d ? d.toLocaleDateString('it-IT') : '-';
}

function formatDataLunga(valore) {
    const d = parseGiorno(valore);
    if (!d) return '-';
    const opzioni = { day: 'numeric', month: 'long' };
    if (d.getFullYear() !== new Date().getFullYear()) opzioni.year = 'numeric';
    return d.toLocaleDateString('it-IT', opzioni);
}

function giornoChiave(valore) {
    return valore ? String(valore).slice(0, 10) : '';
}

// Stato reale del percorso: se è ancora 'attivo' ma la data è passata,
// lo trattiamo come chiuso (completato se tutto usato, altrimenti scaduto).
function statoEffettivo(percorso, oggi) {
    if (percorso.stato !== 'attivo') return percorso.stato;

    const fine = parseGiorno(percorso.data_scadenza);
    if (!fine || fine >= oggi) return 'attivo';

    const servizi = percorso.percorsi_servizi || [];
    const tuttoUsato = servizi.length > 0 &&
        servizi.every(s => s.quantita_usata >= s.quantita_totale);
    return tuttoUsato ? 'completato' : 'scaduto';
}

// Sostituisce il nome copiato in percorsi_servizi con quello della tabella services (stesso numero di servizio).
// Se un servizio non si trova, resta il nome copiato.
async function nomiEleganti(percorsi) {
    const righe = percorsi.flatMap(p => p.percorsi_servizi || []);
    const ids = [...new Set(righe.map(s => s.servizio_id).filter(id => id != null))];
    if (ids.length === 0) return;

    const { data, error } = await _supabase.from('services').select('id, nome_servizio').in('id', ids);
    if (error) {
        console.error('Errore lettura nomi servizi:', error);
        return;
    }
    const mappa = new Map((data || []).map(sv => [String(sv.id), String(sv.nome_servizio || '').trim()]));
    righe.forEach(r => {
        const nome = mappa.get(String(r.servizio_id));
        if (nome) r.nome_servizio = nome;
    });
}

function riepilogoServizi(servizi) {
    return (servizi || [])
        .map(s => `${s.nome_servizio}: ${s.quantita_usata}/${s.quantita_totale}`)
        .join(' · ');
}

// ---------------------------------------------------------------
// Caricamento e disegno della pagina
// ---------------------------------------------------------------

async function caricaTutto(userId) {
    const [rRichieste, rPercorsi, rStorico] = await Promise.all([
        _supabase.from('richieste_percorsi').select('*')
            .eq('cliente_id', userId)
            .order('data_richiesta', { ascending: false }),
        _supabase.from('percorsi').select('*, percorsi_servizi(*)')
            .eq('cliente_id', userId)
            .in('stato', ['attivo', 'completato', 'scaduto'])
            .order('data_inizio', { ascending: false }),
        _supabase.from('storico_percorsi').select('*')
            .eq('cliente_id', userId)
            .order('created_at', { ascending: false })
    ]);

    if (rRichieste.error) console.error('Errore caricamento richieste:', rRichieste.error);
    if (rPercorsi.error) console.error('Errore caricamento percorsi:', rPercorsi.error);
    if (rStorico.error) console.error('Errore caricamento storico percorsi:', rStorico.error);

    const richieste = rRichieste.error ? [] : (rRichieste.data || []);
    const percorsi = rPercorsi.error ? [] : (rPercorsi.data || []);
    const storico = rStorico.error ? [] : (rStorico.data || []);

    // Nomi dei servizi sempre eleganti (dalla tabella services), non quelli copiati nel percorso
    await nomiEleganti(percorsi);

    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);

    const conStato = percorsi.map(p => ({ p, stato: statoEffettivo(p, oggi) }));
    const attivo = conStato.find(x => x.stato === 'attivo');
    const chiusi = conStato.filter(x => x.stato !== 'attivo');

    const proposta = richieste.find(r => r.stato === 'proposta_inviata');
    renderizzaProposta(proposta, userId);

    // Le visite sono le pieghe del percorso: ci serve sapere quali servizi sono pieghe
    const idPieghe = attivo ? await caricaIdPieghe(attivo.p.percorsi_servizi || []) : new Set();
    renderizzaPercorsoAttivo(attivo ? attivo.p : null, oggi, idPieghe);
    renderizzaVuoto(richieste, !!proposta, !!attivo);
    renderizzaCompletati(storico, chiusi);

    if (rRichieste.error) {
        document.getElementById('storico-container').innerHTML =
            '<div class="empty-state">Impossibile caricare le richieste al momento.</div>';
    } else {
        renderizzaRichieste(richieste);
    }
}

// ---------------------------------------------------------------
// 1. Proposta da confermare
// ---------------------------------------------------------------

function renderizzaProposta(proposta, userId) {
    const container = document.getElementById('proposta-container');

    if (!proposta) {
        container.innerHTML = '';
        return;
    }

    const servizi = proposta.dettagli_percorso?.servizi || [];

    const righe = servizi.map(s => `
        <div class="servizio-riga">
            <span class="nome">${esc(s.servizio)}</span>
            <span class="servizio-stato">× ${esc(s.qty)}</span>
        </div>
    `).join('');

    const prezzo = proposta.prezzo_totale != null
        ? new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(proposta.prezzo_totale)
        : '-';

    container.innerHTML = `
        <div class="proposta-nuova">
            <span class="chip chip-gold">Proposta per te</span>
            <div class="prezzo">${prezzo}</div>
            <div class="sub">Preparata dal salone per te</div>

            <div class="servizi-titolo">IL TUO PERCORSO COMPRENDE</div>
            ${righe}

            ${proposta.note ? `
                <div class="nota-proposta">
                    <span>Una nota per te</span>
                    "${esc(proposta.note)}"
                </div>
            ` : ''}

            <button type="button" class="btn-primario" id="btnAccetta">Accetta la proposta</button>
            <button type="button" class="btn-secondario" id="btnRifiuta">Rifiuta</button>
        </div>
    `;

    document.getElementById('btnAccetta').addEventListener('click', () => rispondiProposta(proposta.id, 'accettato', userId));
    document.getElementById('btnRifiuta').addEventListener('click', () => rispondiProposta(proposta.id, 'rifiutato', userId));
}

async function rispondiProposta(richiestaId, nuovoStato, userId) {
    if (nuovoStato === 'rifiutato') {
        const conferma = confirm('Sei sicura di voler rifiutare questa proposta?');
        if (!conferma) return;
    }

    const { error } = await _supabase
        .from('richieste_percorsi')
        .update({ stato: nuovoStato })
        .eq('id', richiestaId);

    if (error) {
        alert('Si è verificato un errore, riprova.');
        console.error(error);
        return;
    }

    await caricaTutto(userId);
}

// ---------------------------------------------------------------
// 2. Percorso in corso
// ---------------------------------------------------------------

function giorniAllaScadenza(percorso, oggi) {
    const fine = parseGiorno(percorso.data_scadenza);
    if (!fine) return null;
    return Math.round((fine - oggi) / 86400000);
}

function testoScadenza(giorni) {
    if (giorni === null) return '';
    if (giorni <= 0) return 'scade oggi';
    if (giorni === 1) return 'scade domani';
    return `scade tra ${giorni} giorni`;
}

// Puntini pieni = usati, vuoti = ancora disponibili. Per quantità alte: barretta e "3 su 8"
function disegnaDisponibilita(usati, totali) {
    const descrizione = `${usati} su ${totali} usati`;

    if (totali > MAX_PUNTINI) {
        const perc = totali > 0 ? Math.min(100, (usati / totali) * 100) : 0;
        return `<span role="img" aria-label="${descrizione}" title="${descrizione}">
                    <span class="mini-barra"><i style="width:${perc}%"></i></span>${usati}/${totali}
                </span>`;
    }

    let puntini = '';
    for (let i = 0; i < totali; i++) {
        puntini += `<span class="puntino ${i < usati ? 'usato' : ''}"></span>`;
    }
    return `<span class="puntini" role="img" aria-label="${descrizione}" title="${descrizione}">${puntini}</span>`;
}
// Legge da 'services' la categoria dei servizi del percorso e restituisce gli id delle pieghe
async function caricaIdPieghe(servizi) {
    const pieghe = new Set();
    const ids = [...new Set(servizi.map(s => s.servizio_id).filter(id => id != null))];
    if (ids.length === 0) return pieghe;

    const { data, error } = await _supabase
        .from('services')
        .select('id, categoria')
        .in('id', ids);

    if (error) {
        console.error('Errore lettura categorie servizi:', error);
        return pieghe;
    }

    (data || []).forEach(s => {
        if (String(s.categoria || '').toLowerCase().includes('piega')) pieghe.add(String(s.id));
    });
    return pieghe;
}

// Una riga del percorso è una piega se la sua categoria è "piega"
// (di riserva: se il nome contiene "piega")
function eRigaPiega(s, idPieghe) {
    if (s.servizio_id != null && idPieghe.has(String(s.servizio_id))) return true;
    return String(s.nome_servizio || '').toLowerCase().includes('piega');
}


function renderizzaPercorsoAttivo(percorso, oggi, idPieghe) {
    const container = document.getElementById('percorso-attivo-container');

    if (!percorso) {
        container.innerHTML = '';
        return;
    }

    const servizi = percorso.percorsi_servizi || [];
    idPieghe = idPieghe || new Set();

    // Totali di tutti i servizi (servono per "Tutto prenotato" e per i percorsi senza pieghe)
    const totali = servizi.reduce((t, s) => t + (Number(s.quantita_totale) || 0), 0);
    const usati = servizi.reduce((t, s) => t + (Number(s.quantita_usata) || 0), 0);
    const restano = Math.max(0, totali - usati);
    const tuttoPrenotato = totali > 0 && restano === 0;

    // Visite in salone = pieghe (ogni visita ha sempre una piega)
    const righePieghe = servizi.filter(s => eRigaPiega(s, idPieghe));
    const visiteTot = righePieghe.reduce((t, s) => t + (Number(s.quantita_totale) || 0), 0);
    const visiteUsate = righePieghe.reduce((t, s) => t + (Number(s.quantita_usata) || 0), 0);
    const visiteRimaste = Math.max(0, visiteTot - visiteUsate);
    const conVisite = visiteTot > 0;

    // Anello: visite se ci sono pieghe, altrimenti servizi (come prima)
    const anelloUsati = conVisite ? visiteUsate : usati;
    const anelloTot = conVisite ? visiteTot : totali;
    const frazione = anelloTot > 0 ? Math.min(1, anelloUsati / anelloTot) : 0;
    const circonferenza = 2 * Math.PI * 34;
    const tratto = (frazione * circonferenza).toFixed(1);

    const giorni = giorniAllaScadenza(percorso, oggi);
    const urgente = giorni !== null && giorni <= 7;
    const nome = percorso.nome_percorso || 'Il tuo percorso';
    const fino = `fino al ${formatDataLunga(percorso.data_scadenza)}`;

    let numeroAnello, sottoAnello, frase, dettaglio, ariaAnello;
    if (conVisite) {
        numeroAnello = String(visiteRimaste);
        sottoAnello = visiteRimaste === 1 ? 'visita rimasta' : 'visite rimaste';
        if (visiteRimaste === 0) frase = 'Hai utilizzato tutte le visite';
        else if (visiteRimaste === 1) frase = 'Ti resta 1 visita in salone';
        else frase = `Ti restano ${visiteRimaste} visite in salone`;
        dettaglio = `${visiteUsate} di ${visiteTot} ${visiteUsate === 1 ? 'già usata' : 'già usate'} · ${fino}`;
        ariaAnello = `${visiteRimaste} visite rimaste su ${visiteTot}`;
    } else {
        numeroAnello = `${usati}/${totali}`;
        sottoAnello = 'usati';
        if (tuttoPrenotato) frase = 'Hai utilizzato tutti i servizi';
        else if (restano === 1) frase = 'Ti resta 1 servizio';
        else frase = `Ti restano ${restano} servizi`;
        dettaglio = fino;
        ariaAnello = `${usati} servizi usati su ${totali}`;
    }

    const righe = servizi.map(s => {
        const tot = Number(s.quantita_totale) || 0;
        const usa = Number(s.quantita_usata) || 0;
        const disp = Math.max(0, tot - usa);
        const sub = disp === 0 ? 'esaurito' : (disp === 1 ? '1 disponibile' : `${disp} disponibili`);

        return `
            <div class="servizio-riga">
                <div class="nome ${disp === 0 ? 'esaurito' : ''}">
                    ${esc(s.nome_servizio)}
                    <span class="servizio-sub">${sub}</span>
                </div>
                <div class="servizio-stato">${disegnaDisponibilita(usa, tot)}</div>
            </div>
        `;
    }).join('');

    container.innerHTML = `
        <div class="hero-card">
            <div class="hero-top">
                <span class="chip ${tuttoPrenotato ? 'chip-gold' : 'chip-ok'}">${tuttoPrenotato ? 'Tutto prenotato' : 'In corso'}</span>
                <span class="hero-scadenza ${urgente ? 'urgente' : ''}">${testoScadenza(giorni)}</span>
            </div>

            <div class="hero-main">
                <svg class="hero-ring" viewBox="0 0 84 84" role="img" aria-label="${ariaAnello}">
                    <circle class="ring-bg" cx="42" cy="42" r="34" fill="none" stroke-width="5"></circle>
                    <circle class="ring-fg" cx="42" cy="42" r="34" fill="none" stroke-width="5" stroke-linecap="round"
                            stroke-dasharray="${tratto} ${circonferenza.toFixed(1)}" transform="rotate(-90 42 42)"></circle>
                    <text class="ring-num" x="42" y="${conVisite ? 44 : 40}" text-anchor="middle"
                          style="${conVisite ? 'font-size:24px;' : ''}">${numeroAnello}</text>
                    <text class="ring-sub" x="42" y="${conVisite ? 58 : 55}" text-anchor="middle"
                          style="${conVisite ? 'font-size:9.5px;' : ''}">${sottoAnello}</text>
                </svg>

                <div class="hero-info">
                    <div class="hero-nome">${esc(nome)}</div>
                    <div class="hero-restano">${frase}</div>
                    <div class="hero-fino">${dettaglio}</div>
                </div>
            </div>

            <div class="servizi-titolo">I TUOI SERVIZI</div>
            ${righe}

            ${tuttoPrenotato ? '' : `<a class="btn-primario" href="${PAGINA_PRENOTAZIONE}">Richiedi i tuoi servizi</a>`}            
        </div>
    `;
}
// ---------------------------------------------------------------
// 3. Nessun percorso: invito a iniziare (o stato della richiesta)
// ---------------------------------------------------------------

function renderizzaVuoto(richieste, haProposta, haAttivo) {
    const container = document.getElementById('percorso-vuoto-container');

    if (haProposta || haAttivo) {
        container.innerHTML = '';
        return;
    }

    const inAttesa = richieste.some(r => r.stato === 'in_attesa');
    const accettata = richieste.some(r => r.stato === 'accettato');

    if (accettata) {
        container.innerHTML = `
            <div class="vuoto-card">
                <span class="chip chip-gold">Richiesta accettata</span>
                <div class="vuoto-titolo">Stiamo preparando il tuo percorso</div>
                <div class="vuoto-testo">Lo attiviamo noi in salone: lo vedrai qui appena è pronto.</div>
            </div>
        `;
        return;
    }

    if (inAttesa) {
        container.innerHTML = `
            <div class="vuoto-card">
                <span class="chip chip-gold">Richiesta inviata</span>
                <div class="vuoto-titolo">Stiamo valutando la tua richiesta</div>
                <div class="vuoto-testo">Ti avviseremo appena la tua proposta è pronta.</div>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="vuoto-card">
            <div class="vuoto-icona" aria-hidden="true">&#10022;</div>
            <div class="vuoto-titolo">Inizia il tuo percorso</div>
            <div class="vuoto-testo">Scegli un pacchetto pensato per i tuoi capelli, oppure raccontaci cosa desideri.</div>
            <a class="btn-primario" href="${PAGINA_PACCHETTI}">Scopri i pacchetti</a>
            <a class="btn-secondario" href="${PAGINA_RICHIESTA}">Richiedi un percorso</a>
        </div>
    `;
}

// ---------------------------------------------------------------
// 4. Scheda "Completati" (percorsi conclusi: completati e scaduti)
// ---------------------------------------------------------------

// Ogni percorso chiuso compare UNA volta sola.
// Lo storico (scritto dal gestionale) e il percorso chiuso si abbinano così:
//   1) stessa data di inizio, 2) stesso nome, 3) i rimasti in ordine (il più vecchio con il più vecchio).
// Nome e riepilogo si prendono dal percorso (più affidabili); dallo storico la data di chiusura.
// Le righe di storico senza percorso (percorsi ormai cancellati) si mostrano da sole.
function renderizzaCompletati(storico, chiusi) {
    const container = document.getElementById('storico-percorsi-container');

    const liberi = [...chiusi];
    const prendi = (condizione) => {
        const i = liberi.findIndex(condizione);
        return i >= 0 ? liberi.splice(i, 1)[0] : null;
    };

    function rigaAbbinata(x, s) {
        return {
            nome: x.p.nome_percorso || s.nome_percorso || 'Percorso',
            esito: x.stato || s.esito,
            fine: s.data_fine || x.p.data_scadenza,
            riepilogo: riepilogoServizi(x.p.percorsi_servizi) || s.riepilogo_servizi || ''
        };
    }

    const righe = [];
    const daAbbinare = [];

    // 1) e 2): stessa data di inizio, oppure stesso nome
    [...storico]
        .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))
        .forEach(s => {
            const x = prendi(c => giornoChiave(c.p.data_inizio) === giornoChiave(s.data_inizio))
                   || prendi(c => (c.p.nome_percorso || '') !== '' && c.p.nome_percorso === s.nome_percorso);
            if (x) righe.push(rigaAbbinata(x, s));
            else daAbbinare.push(s);
        });

    // 3) i rimasti in ordine di chiusura
    liberi.sort((a, b) => String(giornoChiave(a.p.data_scadenza)).localeCompare(String(giornoChiave(b.p.data_scadenza))));
    daAbbinare.forEach(s => {
        const x = liberi.length ? liberi.shift() : null;
        righe.push(x ? rigaAbbinata(x, s) : {
            nome: s.nome_percorso || 'Percorso',
            esito: s.esito,
            fine: s.data_fine,
            riepilogo: s.riepilogo_servizi || ''
        });
    });

    // Percorsi chiusi che non hanno (ancora) la riga di storico
    liberi.forEach(x => righe.push({
        nome: x.p.nome_percorso || 'Percorso',
        esito: x.stato,
        fine: x.p.data_scadenza,
        riepilogo: riepilogoServizi(x.p.percorsi_servizi)
    }));

    if (righe.length === 0) {
        container.innerHTML = '<div class="empty-state">Nessun percorso concluso.</div>';
        return;
    }

    righe.sort((a, b) => String(giornoChiave(b.fine)).localeCompare(String(giornoChiave(a.fine))));

    container.innerHTML = righe.map(r => {
        const completato = r.esito === 'completato';
        return `
            <div class="done-card ${completato ? '' : 'scaduto'}">
                <div class="done-top">
                    <span class="done-nome">${esc(r.nome)}</span>
                    <span class="chip ${completato ? 'chip-ok' : 'chip-muted'}">${completato ? 'Completato' : 'Scaduto'}</span>
                </div>
                <div class="done-dettaglio">${esc(r.riepilogo)}${r.riepilogo ? ' · ' : ''}chiuso il ${formatData(r.fine)}</div>
            </div>
        `;
    }).join('');
}
// ---------------------------------------------------------------
// 5. Scheda "Le mie richieste"
// ---------------------------------------------------------------

function renderizzaRichieste(richieste) {
    const container = document.getElementById('storico-container');

    if (!richieste || richieste.length === 0) {
        container.innerHTML = '<div class="empty-state">Nessuna richiesta ancora inviata.</div>';
        return;
    }

    const etichette = {
        'in_attesa': { testo: 'In valutazione', classe: 'chip-muted' },
        'proposta_inviata': { testo: 'Proposta ricevuta', classe: 'chip-gold' },
        'accettato': { testo: 'Accettata', classe: 'chip-ok' },
        'rifiutato': { testo: 'Rifiutata', classe: 'chip-muted' }
    };

    container.innerHTML = richieste.map(r => {
        const servizi = r.dettagli_percorso?.servizi || [];
        const nomiServizi = servizi.map(s => `${s.qty}× ${s.servizio}`).join(', ');
        const data = r.data_richiesta ? new Date(r.data_richiesta).toLocaleDateString('it-IT') : '';
        const nome = r.dettagli_percorso?.nome_percorso || (data ? `Richiesta del ${data}` : 'Richiesta');
        const et = etichette[r.stato] || { testo: r.stato, classe: 'chip-muted' };

        return `
            <div class="done-card ${r.stato === 'rifiutato' ? 'scaduto' : ''}">
                <div class="done-top">
                    <span class="done-nome">${esc(nome)}</span>
                    <span class="chip ${et.classe}">${esc(et.testo)}</span>
                </div>
                <div class="done-dettaglio">${esc(nomiServizi)}${nomiServizi && data ? ' · ' : ''}${data}</div>
            </div>
        `;
    }).join('');
}