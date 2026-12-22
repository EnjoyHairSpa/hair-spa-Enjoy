// appuntamenti.js — "I miei appuntamenti"
// Prossimo appuntamento in evidenza, altri in programma, ultime 3 visite con "Riprenota".

const TELEFONO_SALONE = '+390952165888';
const CATEGORIA_SHAMPOO = 'Detersione';
const MESI_BREVI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

document.addEventListener('DOMContentLoaded', async () => {
    // Stessa verifica d'accesso delle altre pagine (legge la sessione salvata, senza chiamare il server)
    let user = null;
    try {
        const { data: { session } } = await _supabase.auth.getSession();
        user = session?.user || null;
    } catch (e) {
        console.error('Errore sessione:', e);
    }

    if (!user) {
        window.location.href = "index.html";
        return;
    }

    caricaPrenotazioni(user.id);

    // Aggiornamento in tempo reale (come prima)
    try {
        attivaAscoltoRealtime(user.id);
    } catch (e) {
        console.error('Errore realtime:', e);
    }
});

function attivaAscoltoRealtime(userId) {
    _supabase
        .channel('cambiamenti-prenotazioni')
        .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'bookings', filter: `cliente_id=eq.${userId}` },
            () => caricaPrenotazioni(userId)
        )
        .subscribe();
}

// ---------------------------------------------------------------
// Utilità
// ---------------------------------------------------------------
function esc(valore) {
    return String(valore ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

// Legge data e ora "alla lettera", senza conversioni di fuso (come il gestionale)
function partiData(stringaData) {
    const m = String(stringaData || '').match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (!m) return null;
    const [, a, me, g, h, mi] = m;
    const giornoData = new Date(Number(a), Number(me) - 1, Number(g));
    return {
        giorno: Number(g),
        meseBreve: MESI_BREVI[Number(me) - 1],
        giornoSettimana: GIORNI[giornoData.getDay()],
        ora: `${h}:${mi}`,
        data: giornoData
    };
}

function testoTraQuanto(dataGiorno) {
    const oggi = new Date();
    oggi.setHours(0, 0, 0, 0);
    const diff = Math.round((dataGiorno - oggi) / 86400000);
    if (diff <= 0) return 'oggi';
    if (diff === 1) return 'domani';
    return `tra ${diff} giorni`;
}

// Servizi da mostrare: niente shampoo (è automatico)
function serviziVisibili(b) {
    return b.servizi.filter(s => s.categoria !== CATEGORIA_SHAMPOO);
}

// Link "Riprenota": servizi ancora visibili, niente shampoo, uno per categoria
function linkRiprenota(b) {
    const categorie = new Set();
    const ids = [];
    b.servizi.forEach(s => {
        if (!s.id || s.visibile !== true || s.categoria === CATEGORIA_SHAMPOO) return;
        if (categorie.has(s.categoria)) return;
        categorie.add(s.categoria);
        ids.push(s.id);
    });
    return ids.length ? 'prenotazione.html?servizi=' + ids.join(',') : null;
}

// ---------------------------------------------------------------
// Caricamento
// ---------------------------------------------------------------
function mostraErroreCaricamento(userId) {
    const futuro = document.getElementById('container-future');
    const passato = document.getElementById('container-past');
    if (passato) passato.innerHTML = '';
    if (!futuro) return;
    futuro.innerHTML = `
        <div class="ap-vuoto">
            Non riusciamo a caricare i tuoi appuntamenti in questo momento.<br>
            <button type="button" id="btnRiprovaApp">Riprova</button>
        </div>`;
    document.getElementById('btnRiprovaApp').onclick = () => {
        futuro.innerHTML = '<div class="ap-vuoto">Ricerca appuntamenti...</div>';
        caricaPrenotazioni(userId);
    };
}

async function caricaPrenotazioni(userId) {
    try {
        // Confronto con "adesso" invariato rispetto alla versione precedente
        const oraAttuale = new Date().toISOString();

        const { data: tutte, error } = await _supabase
            .from('bookings')
            .select(`
                *,
                services!bookings_servizio_id_fkey (id, nome_servizio, categoria, visibile)
            `)
            .eq('cliente_id', userId)
            .order('data_ora', { ascending: true });

        if (error) {
            console.error("Errore caricamento:", error);
            mostraErroreCaricamento(userId);
            return;
        }

        // Stesso raggruppamento di prima: stessa data e ora = stessa visita
        const raggruppate = (tutte || []).reduce((acc, b) => {
            const chiave = b.data_ora;
            if (!acc[chiave]) acc[chiave] = { ...b, servizi: [] };
            if (b.services?.nome_servizio) {
                acc[chiave].servizi.push({
                    id: b.services.id,
                    nome: b.services.nome_servizio,
                    categoria: b.services.categoria,
                    visibile: b.services.visibile
                });
            }
            return acc;
        }, {});

        const lista = Object.values(raggruppate);   // dalla più vecchia alla più nuova

        const future = lista.filter(b => b.data_ora >= oraAttuale && (b.stato === 'in_attesa' || b.stato === 'confermata'));
        // Le 3 visite più recenti, dalla più nuova
        const passate = lista.filter(b => b.data_ora < oraAttuale && b.stato === 'confermata').slice(-3).reverse();

        renderizzaFuture(future);
        renderizzaPassate(passate);
    } catch (e) {
        console.error("Errore imprevisto caricamento:", e);
        mostraErroreCaricamento(userId);
    }
}

// ---------------------------------------------------------------
// Disegno
// ---------------------------------------------------------------
function chipStato(b) {
    return b.stato === 'confermata'
        ? '<span class="ap-chip ok">✓ Confermato</span>'
        : '<span class="ap-chip att">&#x23F3; In attesa di conferma</span>';
}


function renderizzaFuture(future) {
    const c = document.getElementById('container-future');
    if (!c) return;

    if (!future.length) {
        c.innerHTML = `
            <p class="pg-label">Il tuo prossimo appuntamento</p>
            <div class="ap-vuoto">
                Nessun appuntamento in programma.<br>Regalati il tuo prossimo momento di relax.
                <br><a href="prenotazione.html">Richiedi un appuntamento</a>
                </div>`;
        return;
    }

    const [prossimo, ...altri] = future;
    const p = partiData(prossimo.data_ora);
    const servizi = serviziVisibili(prossimo);
    const inAttesa = prossimo.stato !== 'confermata';

    let html = `
        <p class="pg-label">${inAttesa ? 'La tua richiesta di appuntamento' : 'Il tuo prossimo appuntamento'}</p>
        <div class="ap-hero${inAttesa ? ' in-attesa' : ''}">
              <div class="ap-top">
                <div class="ap-cal">
                    <div class="m">${p ? p.meseBreve : ''}</div>
                    <div class="g">${p ? p.giorno : '-'}</div>
                    <div class="w">${p ? p.giornoSettimana : ''}</div>
                </div>
                <div>
                    <div class="ap-ora">${p ? 'ore ' + p.ora : esc(prossimo.data_ora)}</div>
                    ${p ? `<div class="ap-tra">${testoTraQuanto(p.data)}</div>` : ''}
                    ${chipStato(prossimo)}
                    ${inAttesa ? '<div class="ap-attesa-nota">Giorno e orario devono ancora essere confermati dal salone.</div>' : ''}                    
                </div>
            </div>
            <div class="ap-servizi">
                ${servizi.length
                    ? servizi.map(s => `<span class="ap-chip sv">${esc(s.nome)}</span>`).join('')
                    : '<span class="ap-chip sv">Servizio personalizzato</span>'}
            </div>
            ${prossimo.note ? `<div class="ap-note">"${esc(prossimo.note)}"</div>` : ''}
            <div class="ap-chiama">
                <span>Per spostarlo o annullarlo chiamaci</span>
                <a href="tel:${TELEFONO_SALONE}">Chiama</a>
            </div>
        </div>`;

    if (altri.length) {
        html += `<p class="pg-label">Altri in programma</p>` + altri.map(b => {
            const d = partiData(b.data_ora);
            const nomi = serviziVisibili(b).map(s => s.nome).join(' · ') || 'Servizio personalizzato';
            return `
                <div class="ap-row">
                    <div class="ap-mini"><div class="g">${d ? d.giorno : '-'}</div><div class="m">${d ? d.meseBreve : ''}</div></div>
                    <div class="ap-rt">${d ? d.giornoSettimana + ', ore ' + d.ora : esc(b.data_ora)}<span>${esc(nomi)}</span></div>
                    ${b.stato === 'confermata' ? '' : '<span class="ap-chip att">Da confermare</span>'}
                    </div>`;
        }).join('');
    }

    c.innerHTML = html;
}

function renderizzaPassate(passate) {
    const c = document.getElementById('container-past');
    if (!c) return;

    if (!passate.length) {
        c.innerHTML = '<div class="ap-vuoto">Il tuo storico apparirà dopo la tua prima visita.</div>';
        return;
    }

    c.innerHTML = passate.map(b => {
        const d = partiData(b.data_ora);
        const servizi = serviziVisibili(b);
        const primo = servizi[0]?.nome || 'Servizio personalizzato';
        const altri = servizi.slice(1).map(s => s.nome).join(' · ');
        const link = linkRiprenota(b);
        return `
            <div class="ap-row">
                <div class="ap-mini"><div class="g">${d ? d.giorno : '-'}</div><div class="m">${d ? d.meseBreve : ''}</div></div>
                <div class="ap-rt">${esc(primo)}${altri ? `<span>${esc(altri)}</span>` : ''}</div>
                ${link ? `<a class="ap-rp" href="${link}">Riprenota</a>` : ''}
            </div>`;
    }).join('');
}