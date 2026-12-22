// prenotazione.js — Prenotazione guidata in 3 passi
// 1) Che servizio vuoi fare?  2) Completa il tuo rituale  3) Quando ti aspettiamo?
// Le regole (obbligatori, upgrade, consigliati) arrivano da Supabase: servizi_regole + servizi_regole_target.
// Restano nel codice: piega obbligatoria, shampoo automatico, logica del pacchetto (margine pieghe), tetto consigli.

// =====================================================
// COSTANTI (cambiale qui se servono)
// =====================================================
const PIEGA_BASE_ID = 1;               // piega aggiunta in automatico
const CONSULENZE_IDS = [30, 31];       // consulenze mostrate nel riquadro in alto
const SENZA_PIEGA_IDS = [30, 31, 53];  // servizi che NON richiedono la piega (consulenze, Iyashi)
const MAX_CONSIGLI = 3;                // carte consiglio grandi (i plus non contano)
// Trattamenti superiori al Rituale biologico (6): se ne è scelto uno, non si consiglia né il rituale né un altro di questi
const LIVELLO_RICOSTRUZIONI = [32, 33, 34, 41];   // Ricostruzione molecolare, Laminazione, Oway, Acido Ialuronico
const CATEGORIA_SHAMPOO = 'Detersione';
const NUMERO_WA = "390952165888";

const NOTA_UPGRADE = "✦ Ottima scelta. Usiamo comunque il servizio del tuo percorso: la piccola differenza la sistemiamo insieme in salone.";

// =====================================================
// GENERATORE CODICE UNIVOCO
// =====================================================
function generaCodiceCloud() {
    const caratteri = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let risultato = '';
    for (let i = 0; i < 6; i++) {
        risultato += caratteri.charAt(Math.floor(Math.random() * caratteri.length));
    }
    return `NS-${risultato}`;
}

// =====================================================
// HELPER PER INVIO E WHATSAPP (invariato)
// =====================================================
window.BookingHelper = window.BookingHelper || {
    formatWA(data) {
        const { nome, cognome, email, telefono, servizi, dataVal, oraVal, note, premioVintoTesto } = data;

        const listaServizi = servizi.split(',')
            .map(s => `  • ${s.trim()}`)
            .join('\n');

        // Data all'italiana solo per il testo (2026-12-27 -> 27/12/2026)
        const p = String(dataVal || '').split('-');
        const dataTesto = p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : dataVal;

        // Senza emoji: non si rovinano su nessun telefono
        const testo = `*RICHIESTA DI APPUNTAMENTO - ENJOY*\n\n` +
                    `Cliente: ${nome} ${cognome}\n` +
                    `Telefono: ${telefono || 'Non indicato'}\n` +
                    `Email: ${email}\n\n` +
                    `Giorno proposto: ${dataTesto}\n` +
                    `Orario proposto: ${oraVal}\n\n` +
                    `Servizi richiesti:\n${listaServizi}\n\n` +
                    (premioVintoTesto ? `*${premioVintoTesto}*\n\n` : "") +
                    (note ? `Note: _${note}_\n\n` : "") +
                    `_Inviata dall'App Enjoy - in attesa di conferma del salone_`;

        return encodeURIComponent(testo);
    },

    async inserisciPrenotazione(supabase, righe) {
        const { error } = await supabase.from('bookings').insert(righe);
        if (error) throw new Error("Errore database: " + error.message);
        return true;
    },
    
        apriWhatsApp({ session, profilo, numeroWA, dataVal, oraVal, noteVal, nomiServizi, premioVintoTesto }) {
        const messaggio = this.formatWA({
            nome: profilo.nome || "Cliente",
            cognome: profilo.cognome || "",
            email: profilo.email || session.user.email,
            telefono: profilo.telefono || "",
            servizi: nomiServizi,
            dataVal,
            oraVal,
            note: noteVal,
            premioVintoTesto
        });

        window.open(`https://wa.me/${numeroWA}?text=${messaggio}`, '_blank');
    },

    async invia(supabase, ctx) {
        await this.inserisciPrenotazione(supabase, ctx.righe);
        this.apriWhatsApp(ctx);
        return true;
    }
};

// =====================================================
// STATO DELLA PAGINA
// =====================================================
const S = {
    session: null,
    profilo: null,
    servizi: [],                 // services visibili
    mappa: new Map(),            // id -> servizio
    regole: [],                  // servizi_regole attive
    target: new Map(),           // regola_id -> [servizio_id in ordine]
    percorso: null,              // percorso attivo (o null)
    disp: new Map(),             // servizio_id -> quantità ancora disponibile nel percorso
    nuova: false,                // cliente che non ha mai prenotato

    // passo 1
    scelti1: new Map(),          // categoria -> servizio_id (uno per categoria)
    consulenze: new Set(),
    catAperta: null,             // categoria aperta nella finestra dei servizi
    consulenzaRifiutata: false,

    // passo 2
    gruppi: [],                  // { base, opzioni, scelto, tipo, titolo, frase, sostituisce }
    domande: [],                 // servizi del percorso da proporre ("lo usi oggi?")
    consigli: [],                // { regola, opzioni }
    extra: new Map(),            // servizio_id -> { daPercorso }
    saltato2: false
};

// =====================================================
// UTILITÀ
// =====================================================
function esc(valore) {
    return String(valore ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function parseGiorno(valore) {
    if (!valore) return null;
    const p = String(valore).slice(0, 10).split('-');
    if (p.length !== 3) return null;
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

const servizio = id => S.mappa.get(Number(id));
const nomeServizio = id => servizio(id)?.nome_servizio || ('Servizio ' + id);
const descrDi = id => String(servizio(id)?.descrizione || '').trim();
const dispDi = id => S.disp.get(Number(id)) || 0;
const copre = id => dispDi(id) > 0;   // il percorso copre questo servizio

function isPiegaId(id) {
    const s = servizio(id);
    if (!s) return false;
    const c = (s.categoria || '').toLowerCase();
    const n = (s.nome_servizio || '').toLowerCase();
    return c.includes('piega') || n.includes('piega');
}

function targetDi(regolaId) {
    return (S.target.get(regolaId) || []).filter(id => S.mappa.has(id));
}

// Regole di un tipo che valgono per un servizio (sul servizio o sulla sua categoria)
function regoleDi(id, tipo) {
    const s = servizio(id);
    if (!s) return [];
    return S.regole.filter(r => r.tipo === tipo &&
        (r.trigger_servizio_id === s.id ||
         (r.trigger_servizio_id == null && r.trigger_categoria === s.categoria)));
}

// Upgrade definiti sul servizio (servizi che possono prenderne il posto)
function upgradesDi(id) {
    const ids = [];
    regoleDi(id, 'upgrade').forEach(r => targetDi(r.id).forEach(t => {
        if (t !== Number(id) && !ids.includes(t)) ids.push(t);
    }));
    return ids;
}

// Titolo/frase della regola di upgrade che porta da "base" a "id"
function infoUpgrade(base, id) {
    const r = regoleDi(base, 'upgrade').find(x => targetDi(x.id).includes(id));
    return r ? (r.titolo || r.frase || '') : '';
}

function mostraAvviso(idElemento, testo) {
    const el = document.getElementById(idElemento);
    if (el) el.textContent = testo || '';
}

// =====================================================
// AVVIO
// =====================================================
document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) {
        // Ci annotiamo dove tornare dopo il login (servizi scelti compresi)
        try {
            sessionStorage.setItem('enjoyDopoLogin', JSON.stringify({
                url: 'prenotazione.html' + window.location.search,
                t: Date.now()
            }));
        } catch (e) { /* se il browser non lo permette, si va comunque al login */ }
        window.location.href = "index.html?auth=required";
        return;
    }
    S.session = session;
    const uid = session.user.id;

    const [rProfilo, rServizi, rRegole, rTarget, rPercorsi, rPrecedenti] = await Promise.all([
        _supabase.from('profiles').select('nome, cognome, email, telefono').eq('id', uid).single(),
        _supabase.from('services').select('*').eq('visibile', true).order('categoria'),
        _supabase.from('servizi_regole').select('*').order('ordine'),
        _supabase.from('servizi_regole_target').select('*').order('ordine'),
        _supabase.from('percorsi').select('*, percorsi_servizi(*)').eq('cliente_id', uid).eq('stato', 'attivo'),
        _supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('cliente_id', uid)
    ]);

    // Profilo
    S.profilo = rProfilo.data || null;
    if (S.profilo && document.getElementById('welcome-user')) {
        document.getElementById('welcome-user').innerText = `Benvenuta, ${S.profilo.nome}`;
    }

    // Servizi
    S.servizi = rServizi.data || [];
    S.servizi.forEach(s => S.mappa.set(Number(s.id), s));

    // Regole (se qualcosa va storto la pagina funziona lo stesso, senza consigli)
    if (rRegole.error) console.error('Errore regole:', rRegole.error);
    if (rTarget.error) console.error('Errore liste regole:', rTarget.error);
    S.regole = rRegole.error ? [] : (rRegole.data || []).filter(r => r.attiva !== false);
    (rTarget.error ? [] : (rTarget.data || [])).forEach(t => {
        if (!S.target.has(t.regola_id)) S.target.set(t.regola_id, []);
        S.target.get(t.regola_id).push(Number(t.servizio_id));
    });

    // Percorso attivo (stessa logica di il-mio-percorso: attivo e non scaduto)
    if (rPercorsi.error) console.error('Errore percorso:', rPercorsi.error);
    const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
    S.percorso = (rPercorsi.data || []).find(p => {
        const fine = parseGiorno(p.data_scadenza);
        return !fine || fine >= oggi;
    }) || null;

    if (S.percorso) {
        (S.percorso.percorsi_servizi || []).forEach(ps => {
            let id = ps.servizio_id != null ? Number(ps.servizio_id) : null;
            if (id == null || !S.mappa.has(id)) {
                const trovato = S.servizi.find(s => s.nome_servizio === ps.nome_servizio);
                id = trovato ? Number(trovato.id) : null;
            }
            if (id == null) return;
            const d = Math.max(0, (Number(ps.quantita_totale) || 0) - (Number(ps.quantita_usata) || 0));
            S.disp.set(id, (S.disp.get(id) || 0) + d);
        });
    }

    // Cliente nuova = nessuna prenotazione mai fatta
    S.nuova = !rPrecedenti.error && rPrecedenti.count === 0;

    renderConsulenza();
    renderPercorso();
    renderCategorie();
    applicaPreselezione();
    collegaEventi();
});

// =====================================================
// PASSO 1
// =====================================================
function renderConsulenza() {
    const box = document.getElementById('boxConsulenza');
    const cont = document.getElementById('consulenzaOpzioni');
    const consulenze = CONSULENZE_IDS.map(servizio).filter(Boolean);

    if (consulenze.length === 0) { box.classList.add('passo-nascosto'); return; }

    if (S.nuova) {
        document.getElementById('consulenzaTitolo').textContent = '✦ È la tua prima volta da noi?';
        document.getElementById('consulenzaTesto').textContent =
            'Inizia dalla consulenza: analizziamo insieme cute e capelli e scegliamo i servizi davvero adatti a te.';
    }

    cont.innerHTML = consulenze.map(s => `
        <div class="riga-servizio ${S.consulenze.has(s.id) ? 'selezionato' : ''}" data-consulenza="${s.id}">
            <span>${esc(s.nome_servizio)}
                ${s.descrizione ? `<span class="descr">${esc(String(s.descrizione).slice(0, 90))}</span>` : ''}
            </span>
            <span class="pallino"></span>
        </div>`).join('');
}

function renderPercorso() {
    const blocco = document.getElementById('bloccoPercorso');
    const righe = [...S.disp.entries()].filter(([, d]) => d > 0);
    if (!S.percorso || righe.length === 0) { blocco.classList.add('passo-nascosto'); return; }

    document.getElementById('bloccoPercorsoRighe').innerHTML = righe.map(([id, d]) => `
        <div class="riga">
            <span><span class="stella">★</span>${esc(nomeServizio(id))}</span>
            <span class="muto">${d === 1 ? '1 disponibile' : d + ' disponibili'}</span>
        </div>`).join('');
    blocco.classList.remove('passo-nascosto');
}

// Solo per la scritta: la foglia 🌿 dei servizi bio va davanti al nome ("🌿 Piante tintorie").
// Il nome vero della categoria (con la foglia dove sta) resta uguale per le regole e il resto del codice.
function etichettaCategoria(cat) {
    const testo = String(cat || '');
    return testo.includes('🌿') ? '🌿 ' + testo.replace(/🌿/g, '').trim() : testo;
}

function serviziSceglibili() {
    return S.servizi.filter(s => s.categoria !== CATEGORIA_SHAMPOO && !CONSULENZE_IDS.includes(Number(s.id)));
}

function renderCategorie() {
    const griglia = document.getElementById('griglia-categorie');
    const categorie = [...new Set(serviziSceglibili().map(s => s.categoria))];

    // Due colonne: a sinistra le categorie bio (quelle con 🌿), a destra le altre.
    // Se una colonna è più corta, al suo posto resta uno spazio vuoto.
    const bio = categorie.filter(c => String(c).includes('🌿'));
    const altre = categorie.filter(c => !String(c).includes('🌿'));
    const celle = [];
    for (let i = 0; i < Math.max(bio.length, altre.length); i++) {
        celle.push(bio[i] ?? null, altre[i] ?? null);
    }

    griglia.innerHTML = celle.map(cat => {
        if (cat === null) return '<span aria-hidden="true"></span>';
        const conStella = serviziSceglibili().some(s => s.categoria === cat && copre(s.id));
        const classi = ['btn-categoria'];
        if (S.catAperta === cat) classi.push('aperta');
        if (S.scelti1.has(cat)) classi.push('con-scelta');
        return `<button type="button" class="${classi.join(' ')}" data-categoria="${esc(cat)}">
                    ${conStella ? '<span class="stella">★</span>' : ''}${esc(etichettaCategoria(cat))}
                </button>`;
    }).join('');

    renderLista();
    aggiornaScelti1();
}

function renderLista() {
    const lista = document.getElementById('lista-servizi');
    if (!S.catAperta) { lista.innerHTML = ''; return; }

    lista.innerHTML = serviziSceglibili().filter(s => s.categoria === S.catAperta).map(s => {
        const sel = S.scelti1.get(S.catAperta) === Number(s.id);
        const d = dispDi(s.id);
        // Descrizione semplice del servizio (colonna services.descrizione)
        const descrizione = s.descrizione ? String(s.descrizione).trim() : '';
        return `
            <div class="riga-servizio ${sel ? 'selezionato' : ''}" data-servizio="${s.id}">
                <span>${d > 0 ? '<span class="stella">★</span>' : ''}${esc(s.nome_servizio)}
                    ${descrizione ? `<span class="descr">${esc(descrizione)}</span>` : ''}
                    ${d > 0 ? `<span class="descr">★ Nel tuo percorso: ${d === 1 ? '1 disponibile' : d + ' disponibili'}</span>` : ''}
                </span>
                <span class="pallino"></span>
            </div>`;
    }).join('');
}
function aggiornaScelti1() {
    const nomi = [...S.consulenze].map(nomeServizio).concat([...S.scelti1.values()].map(nomeServizio));
    document.getElementById('sceltiPasso1').textContent = nomi.length ? 'Hai scelto: ' + nomi.join(', ') : '';
}

// ---------- Finestra dei servizi della categoria (sale dal basso) ----------
let foglioApertoAlle = 0;   // momento dell'apertura: lo sfondo non chiude nei primi istanti

function apriFoglio(cat) {
    foglioApertoAlle = Date.now();
    document.getElementById('foglioTitolo').textContent = etichettaCategoria(cat);
    document.getElementById('foglioServizi').classList.remove('passo-nascosto');
    document.body.classList.add('foglio-aperto');
    const corpo = document.querySelector('#foglioServizi .foglio-corpo');
    if (corpo) corpo.scrollTop = 0;
}

function chiudiFoglio() {
    document.getElementById('foglioServizi').classList.add('passo-nascosto');
    document.body.classList.remove('foglio-aperto');
    S.catAperta = null;
    renderCategorie();
}

// ?servizi=47,45 (riquadri "Prenotazione rapida" della home)
function applicaPreselezione() {
    const parametro = new URLSearchParams(window.location.search).get('servizi');
    if (!parametro) return;

    const ids = [...new Set(parametro.split(',').map(v => parseInt(v, 10)).filter(n => Number.isInteger(n) && n > 0))].slice(0, 20);
    ids.forEach(id => {
        const s = servizio(id);
        if (!s) return;
        if (CONSULENZE_IDS.includes(id)) { S.consulenze.add(id); return; }
        if (s.categoria === CATEGORIA_SHAMPOO) return;
        S.scelti1.set(s.categoria, id);
    });
    // Le categorie scelte mostrano il ✓; la finestra dei servizi resta chiusa
    renderConsulenza();
    renderCategorie();
}

// =====================================================
// PASSO 2: costruzione del rituale
// =====================================================
function creaGruppo(base, tipo, regola) {
    base = Number(base);
    return {
        base,
        opzioni: [base, ...upgradesDi(base)],
        scelto: base,
        tipo,                                  // scelto | obbligatorio | piega | percorso
        titolo: regola?.titolo || null,
        frase: regola?.frase || null,
        sostituisce: null                      // servizio del percorso sostituito da un upgrade scelto al passo 1
    };
}

function presenti() {
    return new Set(S.gruppi.flatMap(g => g.opzioni));
}

// Unità del percorso "tenute da parte": es. il rituale serve al colore ancora da fare
function calcolaRiservati(idsOggi) {
    const riservati = new Map();
    S.disp.forEach((d, c) => {
        if (d <= 0 || idsOggi.has(c)) return;
        regoleDi(c, 'obbligatorio').forEach(r => {
            const t = targetDi(r.id)[0];
            if (t) riservati.set(t, (riservati.get(t) || 0) + d);
        });
    });
    return riservati;
}

function pieghePercorso() {
    let tot = 0;
    S.disp.forEach((d, id) => { if (isPiegaId(id)) tot += d; });
    return tot;
}

// Se un upgrade di "id" è già tra i servizi scelti, lo segna come sostituto e ritorna true
function segnaSostituto(id) {
    const upg = upgradesDi(id);
    const g = S.gruppi.find(x => upg.includes(x.base));
    if (!g) return false;
    if (!g.sostituisce) g.sostituisce = id;
    return true;
}

function costruisciPasso2() {
    S.gruppi = [];
    S.domande = [];
    S.consigli = [];
    S.extra = new Map();

    // 1. Servizi scelti al passo 1
    [...S.scelti1.values()].forEach(id => S.gruppi.push(creaGruppo(id, 'scelto', null)));

    // 2. Obbligatori, a cascata
    for (let i = 0; i < S.gruppi.length; i++) {
        regoleDi(S.gruppi[i].base, 'obbligatorio').forEach(r => {
            const o = targetDi(r.id)[0];
            if (!o || presenti().has(o)) return;
            if (segnaSostituto(o)) return;
            S.gruppi.push(creaGruppo(o, 'obbligatorio', r));
        });
    }

    // 3. Percorso: nessun servizio orfano (margine = pieghe rimaste − servizi rimasti del tipo)
    if (S.percorso && S.gruppi.length > 0) {
        const P = pieghePercorso();
        const riservati = calcolaRiservati(new Set(S.gruppi.map(g => g.base)));

        S.disp.forEach((d, id) => {
            if (d <= 0 || CONSULENZE_IDS.includes(id) || !S.mappa.has(id)) return;
            if (presenti().has(id)) return;
            if (segnaSostituto(id)) return;
            if (isPiegaId(id)) return;   // le pieghe non si aggiungono qui (ci pensa il punto 4)//
            if (P > 0 && P - d <= 0) {
                S.gruppi.push(creaGruppo(id, 'percorso', null));   // entra bloccato
            } else if (d - (riservati.get(id) || 0) > 0) {
                S.domande.push(id);                                // "lo usi oggi?"
            }
        });
    }

    // 4. Piega obbligatoria con i servizi per i capelli
    const servePiega = S.gruppi.some(g => !SENZA_PIEGA_IDS.includes(g.base) && !isPiegaId(g.base));
    if (servePiega && !S.gruppi.some(g => isPiegaId(g.base)) && S.mappa.has(PIEGA_BASE_ID)) {
        S.gruppi.push(creaGruppo(PIEGA_BASE_ID, 'piega', null));
    }

    // 5. Consigliati (ognuno ricorda da quale servizio nasce: "base", per disegnarlo sotto la sua carta)
    const viste = new Set();
    const offerti = new Set();   // lo stesso servizio non compare in due consigli
    // Mai proporre un "passo indietro": niente servizio se è già scelto un suo upgrade
    // (es. Oway scelta → niente Rituale) e niente alternativa dello stesso livello (es. Oway → niente Molecolare)
    const basi = new Set(S.gruppi.map(g => g.base));
    const giaSuperato = id => upgradesDi(id).some(u => basi.has(u)) ||
        (LIVELLO_RICOSTRUZIONI.includes(id) && LIVELLO_RICOSTRUZIONI.some(x => basi.has(x)));
    S.gruppi.map(g => g.base).forEach(b => regoleDi(b, 'consigliato').forEach(r => {
        if (viste.has(r.id)) return;
        viste.add(r.id);
        const pres = presenti();
        const catOccupate = new Set(S.gruppi.map(g => servizio(g.base)?.categoria));
        let opz = r.target_categoria
            ? S.servizi.filter(s => s.categoria === r.target_categoria).map(s => Number(s.id))
            : targetDi(r.id);
        opz = opz.filter(id => S.mappa.has(id) && !pres.has(id) && !CONSULENZE_IDS.includes(id) &&
                               !catOccupate.has(servizio(id).categoria) && !offerti.has(id) && !giaSuperato(id));
        if (opz.length > 0) {
            opz.forEach(id => offerti.add(id));
            S.consigli.push({ regola: r, opzioni: opz, base: b });
        }
    }));
}

// =====================================================
// PASSO 2: disegno
// =====================================================
function etichetteBase(g) {
    const t = [];
    const daPercorso = copre(g.base);
    if (daPercorso) t.push('<span class="etichetta etichetta-oro">★ dal percorso</span>');
    if (g.tipo === 'obbligatorio' && daPercorso) t.push('<span class="etichetta etichetta-grigia">incluso</span>');
    if (g.tipo === 'piega') t.push(`<span class="etichetta etichetta-grigia">${daPercorso ? 'inclusa' : 'inclusa nel rituale'}</span>`);
    if (g.tipo === 'percorso') t.push('<span class="etichetta etichetta-grigia">serve per completare il tuo percorso</span>');
    return t.join('');
}

function mostraNotaGruppo(g) {
    return (g.scelto !== g.base && copre(g.base)) ||
           (g.scelto === g.base && g.sostituisce && copre(g.sostituisce));
}

function htmlGruppo(g, i) {
    const nomeBase = nomeServizio(g.base);
    const titolo = g.titolo || (g.tipo === 'piega' ? 'La tua piega' : nomeBase);
    const frase = g.frase ? `<p class="carta-frase">${esc(g.frase)}</p>` : '';
    const nota = `<div class="nota-oro" ${mostraNotaGruppo(g) ? '' : 'style="display:none"'} data-nota="${i}">${NOTA_UPGRADE}</div>`;

    if (g.opzioni.length === 1) {
        return `
            <div class="carta">
                <div class="riga-fissa">
                    <span>${esc(nomeBase)}</span>
                    <span>${etichetteBase(g)}</span>
                </div>
                ${g.titolo || g.frase ? `<p class="carta-frase" style="margin-top:6px">${esc(g.frase || g.titolo)}</p>` : ''}
                ${nota}
            </div>`;
    }

    const opzioni = g.opzioni.map(id => {
        const isBase = id === g.base;
        const descr = isBase ? '' : (descrDi(id) || infoUpgrade(g.base, id));
            return `
            <div class="opzione ${g.scelto === id ? 'selezionato' : ''}" data-gruppo="${i}" data-id="${id}">
                <span class="pallino"></span>
                <span class="testo">${isBase && g.tipo === 'scelto' ? '' : ''}${esc(nomeServizio(id))}
                    ${descr ? `<span class="descr">${esc(descr)}</span>` : ''}
                    ${isBase ? etichetteBase(g) : ''}
                    ${!isBase && id === g.opzioni[1] ? '<span class="etichetta etichetta-oro">✦ consigliato</span>' : ''}                </span>
            </div>`;
    }).join('');

    return `
        <div class="carta">
            <p class="carta-titolo">${esc(titolo)}</p>
            ${frase}
            ${opzioni}
            ${nota}
        </div>`;
}

function htmlDomanda(id) {
    const attivo = S.extra.has(id);
    return `
        <div class="carta">
            <p class="carta-titolo"><span class="stella">★</span>Dal tuo percorso</p>
            <p class="carta-frase">Vuoi usare oggi questo servizio del tuo percorso?</p>
            <div class="opzione ${attivo ? 'selezionato' : ''}" data-domanda="${id}">
                <span class="pallino"></span>
                <span class="testo">${esc(nomeServizio(id))}
                    <span class="descr">${dispDi(id) === 1 ? '1 disponibile' : dispDi(id) + ' disponibili'}</span>
                </span>
            </div>
        </div>`;
}

function htmlConsiglio(c, i) {
    const r = c.regola;
    const titolo = r.titolo || (c.opzioni.length === 1 ? nomeServizio(c.opzioni[0]) : 'Ti consigliamo');
    // Carta "agganciata" a quella sopra (bordo oro a sinistra): è il consiglio legato a quel servizio
    return `
        <div class="carta" style="margin-left: 14px; border-left: 2px solid rgba(212, 175, 55, 0.45);">
            <p class="carta-titolo">${esc(titolo)}</p>
            ${r.frase ? `<p class="carta-frase">${esc(r.frase)}</p>` : ''}
            ${c.opzioni.map(id => `
                <div class="opzione ${S.extra.has(id) ? 'selezionato' : ''}" data-consiglio="${i}" data-id="${id}">
                    <span class="pallino"></span>
                    <span class="testo">${esc(nomeServizio(id))}
                        ${descrDi(id) ? `<span class="descr">${esc(descrDi(id))}</span>` : ''}
                    </span>
                    </div>`).join('')}
        </div>`;
}

function htmlPlus(c, i) {
    const r = c.regola;
    return c.opzioni.map(id => {
        const titolo = c.opzioni.length === 1 ? (r.titolo || nomeServizio(id)) : nomeServizio(id);
        const sotto = c.opzioni.length === 1 ? (r.titolo ? nomeServizio(id) + (r.frase ? ' · ' + r.frase : '') : (r.frase || '')) : (r.frase || '');
        const sottoFinale = sotto || descrDi(id);
        const agg = S.extra.has(id);
            return `
            <div class="carta-plus">
                <span class="testo"><strong>${esc(titolo)}</strong>
                    ${sottoFinale ? `<span class="descr">${esc(sottoFinale)}</span>` : ''}
                    </span>
                <button type="button" class="btn-plus ${agg ? 'aggiunto' : ''}" data-consiglio="${i}" data-id="${id}">
                    ${agg ? '✓ Aggiunto' : '+ Aggiungi'}
                </button>
            </div>`;
    }).join('');
}

function renderPasso2() {
    const normali = [];
    const plus = [];
    S.consigli.forEach((c, i) => (c.regola.plus ? plus : normali).push({ c, i }));

    // Ogni consiglio compare subito sotto la carta del servizio da cui nasce (tetto MAX_CONSIGLI invariato)
    const mostrati = normali.slice(0, MAX_CONSIGLI);
    const consigliDi = base => mostrati.filter(x => x.c.base === base).map(x => htmlConsiglio(x.c, x.i)).join('');
    const basi = new Set(S.gruppi.map(g => g.base));
    const orfani = mostrati.filter(x => !basi.has(x.c.base)).map(x => htmlConsiglio(x.c, x.i)).join('');

    document.getElementById('carteRituale').innerHTML =
        S.gruppi.map((g, gi) => htmlGruppo(g, gi) + consigliDi(g.base)).join('') +
        orfani +
        S.domande.map(htmlDomanda).join('');

    const zonaPlus = document.getElementById('zonaPlus');
    if (plus.length > 0) {
        document.getElementById('cartePlus').innerHTML = plus.map(x => htmlPlus(x.c, x.i)).join('');
        zonaPlus.classList.remove('passo-nascosto');
    } else {
        zonaPlus.classList.add('passo-nascosto');
    }
}

// Un servizio per categoria anche tra i consigli
function attivaExtra(id) {
    const cat = servizio(id)?.categoria;
    [...S.extra.keys()].forEach(altro => {
        if (altro !== id && servizio(altro)?.categoria === cat) S.extra.delete(altro);
    });
    S.extra.set(id, { daPercorso: false });
}

// =====================================================
// RIGHE FINALI DELLA PRENOTAZIONE
// =====================================================
function righeFinali() {
    const righe = [];
    const aggiungi = (id, upgradeDi) => {
        id = Number(id);
        if (!righe.some(r => r.id === id)) righe.push({ id, upgradeDi: upgradeDi || null });
    };

    S.consulenze.forEach(id => aggiungi(id, null));

    S.gruppi.forEach(g => {
        let up = null;
        if (g.scelto !== g.base && copre(g.base)) up = g.base;
        else if (g.scelto === g.base && g.sostituisce && copre(g.sostituisce)) up = g.sostituisce;
        aggiungi(g.scelto, up);
    });

    S.extra.forEach((v, id) => aggiungi(id, null));

    // Piega di sicurezza
    const servePiega = righe.some(r => !SENZA_PIEGA_IDS.includes(r.id) && !isPiegaId(r.id));
    if (servePiega && !righe.some(r => isPiegaId(r.id)) && S.mappa.has(PIEGA_BASE_ID)) aggiungi(PIEGA_BASE_ID, null);

    // Shampoo automatico con la piega
    if (righe.some(r => isPiegaId(r.id))) {
        const shampoo = S.servizi.find(s => s.categoria === CATEGORIA_SHAMPOO);
        if (shampoo) aggiungi(shampoo.id, null);
    }

    return righe;
}

function renderRiepilogo() {
    const righe = righeFinali().filter(r => servizio(r.id)?.categoria !== CATEGORIA_SHAMPOO);
    document.getElementById('riepilogo').innerHTML = righe.map(r => `
        <div class="riga">
            ${copre(r.id) || r.upgradeDi ? '<span class="stella">★</span>' : ''}${esc(nomeServizio(r.id))}
            ${r.upgradeDi ? '<span class="etichetta etichetta-oro">upgrade · differenza in salone</span>' : ''}
        </div>`).join('');
}

// =====================================================
// NAVIGAZIONE
// =====================================================
function mostraPasso(n) {
    [1, 2, 3].forEach(i => document.getElementById('passo' + i).classList.toggle('passo-nascosto', i !== n));
    document.querySelectorAll('#stepper span').forEach(sp => {
        const p = Number(sp.dataset.passo);
        sp.classList.toggle('attivo', p === n);
        sp.classList.toggle('fatto', p < n);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function vaiAvantiDa1() {
    costruisciPasso2();
    const vuoto = S.gruppi.length === 0 && S.domande.length === 0 && S.consigli.length === 0;
    S.saltato2 = vuoto;
    if (vuoto) {
        renderRiepilogo();
        mostraPasso(3);
    } else {
        renderPasso2();
        mostraPasso(2);
    }
}

// =====================================================
// EVENTI
// =====================================================
function collegaEventi() {
    // Consulenze
    document.getElementById('consulenzaOpzioni').addEventListener('click', e => {
        const riga = e.target.closest('[data-consulenza]');
        if (!riga) return;
        const id = Number(riga.dataset.consulenza);
        S.consulenze.has(id) ? S.consulenze.delete(id) : S.consulenze.add(id);
        renderConsulenza();
        aggiornaScelti1();
        mostraAvviso('avvisoPasso1', '');
    });

    // Categorie: il tocco apre la finestra con i servizi della categoria
    document.getElementById('griglia-categorie').addEventListener('click', e => {
        const btn = e.target.closest('[data-categoria]');
        if (!btn) return;
        const cat = btn.dataset.categoria;
        S.catAperta = cat;
        renderCategorie();
        apriFoglio(cat);
    });

    // Servizi nella finestra (uno per categoria)
    document.getElementById('lista-servizi').addEventListener('click', e => {
        const riga = e.target.closest('[data-servizio]');
        if (!riga) return;
        const id = Number(riga.dataset.servizio);
        const cat = servizio(id).categoria;
        if (S.scelti1.get(cat) === id) S.scelti1.delete(cat);
        else S.scelti1.set(cat, id);
        renderCategorie();
        mostraAvviso('avvisoPasso1', '');
    });

    // Chiusura della finestra: Conferma scelta, ✕, tocco fuori, tasto Esc
    document.getElementById('btnConfermaFoglio').addEventListener('click', chiudiFoglio);
    document.getElementById('btnChiudiFoglio').addEventListener('click', chiudiFoglio);
    // Tocco sullo sfondo scuro: chiude solo se il tocco INIZIA e FINISCE sullo sfondo
    // e non subito dopo l'apertura (evita che il primo tocco sul telefono chiuda la finestra)
    let toccoIniziatoSulloSfondo = false;
    const sfondo = document.getElementById('foglioServizi');
    sfondo.addEventListener('pointerdown', e => {
        toccoIniziatoSulloSfondo = (e.target === sfondo);
    });
    sfondo.addEventListener('click', e => {
        const appenaAperto = Date.now() - foglioApertoAlle < 500;
        if (e.target === sfondo && toccoIniziatoSulloSfondo && !appenaAperto) chiudiFoglio();
        toccoIniziatoSulloSfondo = false;
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !document.getElementById('foglioServizi').classList.contains('passo-nascosto')) chiudiFoglio();
    });

    // Avanti dal passo 1
    document.getElementById('btnAvanti1').addEventListener('click', () => {
        if (S.scelti1.size === 0 && S.consulenze.size === 0) {
            mostraAvviso('avvisoPasso1', 'Scegli almeno un servizio o la consulenza.');
            return;
        }
        if (S.nuova && S.consulenze.size === 0 && !S.consulenzaRifiutata) {
            document.getElementById('popupConsulenza').classList.remove('passo-nascosto');
            return;
        }
        vaiAvantiDa1();
    });

    // Popup consulenza
    document.getElementById('btnTengoConsulenza').addEventListener('click', () => {
        document.getElementById('popupConsulenza').classList.add('passo-nascosto');
        document.getElementById('boxConsulenza').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    document.getElementById('btnSenzaConsulenza').addEventListener('click', () => {
        S.consulenzaRifiutata = true;
        document.getElementById('popupConsulenza').classList.add('passo-nascosto');
        if (S.scelti1.size === 0) {
            mostraAvviso('avvisoPasso1', 'Scegli almeno un servizio per continuare.');
            return;
        }
        vaiAvantiDa1();
    });

    // Passo 2: scelte nelle carte
    document.getElementById('passo2').addEventListener('click', e => {
        const opz = e.target.closest('[data-gruppo]');
        if (opz) {
            const g = S.gruppi[Number(opz.dataset.gruppo)];
            g.scelto = Number(opz.dataset.id);
            renderPasso2();
            return;
        }

        const dom = e.target.closest('[data-domanda]');
        if (dom) {
            const id = Number(dom.dataset.domanda);
            if (S.extra.has(id)) S.extra.delete(id);
            else S.extra.set(id, { daPercorso: true });
            renderPasso2();
            return;
        }

        const cons = e.target.closest('[data-consiglio]');
        if (cons) {
            const id = Number(cons.dataset.id);
            if (S.extra.has(id)) S.extra.delete(id);
            else attivaExtra(id);
            renderPasso2();
        }
    });

    document.getElementById('btnIndietro2').addEventListener('click', () => mostraPasso(1));
    document.getElementById('btnAvanti2').addEventListener('click', () => {
        renderRiepilogo();
        mostraPasso(3);
    });
    document.getElementById('btnIndietro3').addEventListener('click', () => mostraPasso(S.saltato2 ? 1 : 2));

    // Invio
    document.getElementById('prenotazioneForm').addEventListener('submit', inviaPrenotazione);
}

// =====================================================
// INVIO
// =====================================================
// Dopo l'invio: pulsante, messaggio che la richiesta va confermata, poi ritorno alla home
const MESSAGGIO_INVIATA = "✦ Grazie! Abbiamo ricevuto la tua richiesta: ti confermiamo l'appuntamento il prima possibile.";

function mostraRichiestaInviata(btn) {
    btn.innerText = "RICHIESTA INVIATA ✓";
    const msg = document.getElementById('bookingMessage');
    if (msg) msg.textContent = MESSAGGIO_INVIATA;
    setTimeout(() => { window.location.href = "index.html"; }, 4000);
}

async function inviaPrenotazione(e) {
    e.preventDefault();
    const btn = document.getElementById('btnPrenota');
    const dataVal = document.getElementById('data').value;
    const oraVal = document.getElementById('orario').value;
    const noteVal = document.getElementById('note').value;
    const session = S.session;

    if (!dataVal || !oraVal) {
        alert("Scegli il giorno e l'orario.");
        return;
    }

    const finali = righeFinali();
    if (finali.length === 0) {
        alert("Seleziona almeno un servizio!");
        mostraPasso(1);
        return;
    }

    btn.disabled = true;
    btn.innerText = "INVIO IN CORSO...";
    try {
        // Una sola categoria per giorno: avviso se quel giorno c'è già una prenotazione con la stessa categoria
        const { data: esistenti } = await _supabase.from('bookings')
            .select('servizio_id')
            .eq('cliente_id', session.user.id)
            .gte('data_ora', `${dataVal}T00:00:00`)
            .lte('data_ora', `${dataVal}T23:59:59`);
        if (esistenti && esistenti.length > 0) {
            const catNuove = new Set(finali.map(r => servizio(r.id)?.categoria).filter(c => c && c !== CATEGORIA_SHAMPOO));
            const doppie = [...new Set(esistenti.map(b => servizio(b.servizio_id)?.categoria).filter(c => catNuove.has(c)))];
            if (doppie.length > 0) {
                const ok = confirm(`Hai già una prenotazione quel giorno per: ${doppie.join(', ')}.\nVuoi inviare comunque questa richiesta?`);
                if (!ok) {
                    btn.disabled = false;
                    btn.innerText = "INVIA LA RICHIESTA AL SALONE";
                    return;
                }
            }
        }

        const dataOraISO = `${dataVal}T${oraVal}:00`;
        const codiceUnivoco = generaCodiceCloud();

        const righe = finali.map(r => ({
            cliente_id: session.user.id,
            servizio_id: r.id,
            guid_locale: servizio(r.id)?.guid_locale || '',
            data_ora: dataOraISO,
            note: noteVal,
            cloud_request_id: codiceUnivoco,
            upgrade_di_servizio_id: r.upgradeDi
        }));

        const nomiSelezionati = finali.map(r => {
            const s = servizio(r.id);
            if (s?.categoria === CATEGORIA_SHAMPOO) return 'Shampoo';
            return nomeServizio(r.id) + (r.upgradeDi ? ` (UPGRADE di ${nomeServizio(r.upgradeDi)})` : '');
        });

        const idsSelezionati = righe.map(r => r.servizio_id);
        const stringaNomiServizi = nomiSelezionati.join(", ");
        const mappaServizi = {};
        S.servizi.forEach(s => { mappaServizi[s.id] = s.nome_servizio; });

        const bookingDataBase = {
            session,
            profilo: S.profilo || { nome: "Cliente", email: session.user.email, telefono: "" },
            numeroWA: NUMERO_WA,
            dataVal,
            oraVal,
            noteVal
        };

        // --- CONTROLLO PANIERE SLOT (invariato) ---
        const risultatoPaniere = await trovaPaniereOInvito(_supabase, session.user.id, idsSelezionati);

        if (risultatoPaniere) {
            await window.BookingHelper.inserisciPrenotazione(_supabase, righe);

            apriPopupSlot({
                risultatoPaniere,
                mappaServizi,
                session,
                codiceUnivoco,
                dataOraISO,
                datiPerWhatsApp: { ...bookingDataBase, nomiServizi: stringaNomiServizi },
                onCompletato: () => {
                    mostraRichiestaInviata(btn);
                },
                onErrore: (error) => {
                    console.error(error);
                    alert("La tua richiesta è stata inviata correttamente. " +
                          "C'è stato un problema nel salvare il premio della slot: " + error.message);
                    mostraRichiestaInviata(btn);
                }                
            });
            return;
        }

        // --- NESSUN PANIERE: INVIO NORMALE ---
        await window.BookingHelper.invia(_supabase, { ...bookingDataBase, righe, nomiServizi: stringaNomiServizi });

        mostraRichiestaInviata(btn);
        
    } catch (error) {
        console.error(error);
        alert("Errore durante la prenotazione: " + error.message);
        btn.disabled = false;
        btn.innerText = "INVIA LA RICHIESTA AL SALONE";
    }
}