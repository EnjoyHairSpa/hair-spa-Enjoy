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

    // Carica i dati iniziali
    caricaPrenotazioni(user.id);

    try {
        impostaPulsanteNotifiche(_supabase, user.id);
    } catch (e) {
        console.error('Errore pulsante notifiche:', e);
    }

    // ATTIVA IL REALTIME: resta in ascolto di cambiamenti nel DB
    try {
        attivaAscoltoRealtime(user.id);
    } catch (e) {
        console.error('Errore realtime:', e);
    }
});

// Funzione Magica Realtime
function attivaAscoltoRealtime(userId) {
    _supabase
        .channel('cambiamenti-prenotazioni') // Nome del canale a scelta
        .on(
            'postgres_changes',
            {
                event: '*', // Ascolta inserimenti, aggiornamenti e cancellazioni
                schema: 'public',
                table: 'bookings',
                filter: `cliente_id=eq.${userId}` // Ascolta solo i cambiamenti dell'utente loggato
            },
            (payload) => {
                console.log('Cambio di stato rilevato in tempo reale!', payload);
                caricaPrenotazioni(userId); // Ricarica la lista non appena riceve la notizia
            }
        )
        .subscribe();
}

// Messaggio al posto della lista quando qualcosa va storto (mai pagina bloccata)
function mostraErroreCaricamento(userId) {
    ['container-future', 'container-past'].forEach(id => {
        const c = document.getElementById(id);
        if (!c) return;
        c.innerHTML = `
            <div class="empty-state" style="opacity:0.8; font-style:italic; font-size:0.8rem; margin-top:20px; text-align:center;">
                Non riusciamo a caricare i tuoi appuntamenti in questo momento.
                <br>
                <button type="button" class="btn-riprova-app"
                        style="margin-top:12px; background:transparent; border:1px solid var(--gold); color:var(--gold); border-radius:8px; padding:8px 16px; font-family:inherit; cursor:pointer;">
                    Riprova
                </button>
            </div>`;
        c.querySelector('.btn-riprova-app').onclick = () => {
            c.innerHTML = '<div class="empty-state" style="opacity:0.5; font-style:italic; font-size:0.8rem; margin-top:20px;">Ricerca appuntamenti...</div>';
            caricaPrenotazioni(userId);
        };
    });
}

async function caricaPrenotazioni(userId) {
    try {
        const oraAttuale = new Date().toISOString();

        const { data: tutte, error } = await _supabase
            .from('bookings')
            .select(`
                *,
                services!bookings_servizio_id_fkey (nome_servizio)
            `)
            .eq('cliente_id', userId)
            .order('data_ora', { ascending: true });

        if (error) {
            console.error("Errore caricamento:", error);
            mostraErroreCaricamento(userId);
            return;
        }

        const raggruppate = (tutte || []).reduce((acc, b) => {
            const chiave = b.data_ora;
            if (!acc[chiave]) {
                acc[chiave] = { ...b, servizi: [] };
            }
            if (b.services?.nome_servizio) {
                acc[chiave].servizi.push(b.services.nome_servizio);
            }
            return acc;
        }, {});

        const listaRaggruppata = Object.values(raggruppate);

        const future = listaRaggruppata.filter(b => b.data_ora >= oraAttuale && (b.stato === 'in_attesa' || b.stato === 'confermata'));
        const passate = listaRaggruppata.filter(b => b.data_ora < oraAttuale && b.stato === 'confermata').slice(0, 3);

        renderizzaLista(future, 'container-future', 'Nessun rituale in programma. Prenota il tuo prossimo momento di relax.');
        renderizzaLista(passate, 'container-past', 'Il tuo storico apparirà dopo la tua prima visita.');
    } catch (e) {
        console.error("Errore imprevisto caricamento:", e);
        mostraErroreCaricamento(userId);
    }
}

function renderizzaLista(lista, elementId, messaggioVuoto) {
    const container = document.getElementById(elementId);
    if (!container) return;

    if (!lista || lista.length === 0) {
        container.innerHTML = `<div class="empty-state" style="opacity:0.5; font-style:italic; font-size:0.8rem; margin-top:20px;">${messaggioVuoto}</div>`;
        return;
    }

    container.innerHTML = lista.map(b => {
        const isConfermata = b.stato === 'confermata';
        const icona = isConfermata ? '✓' : '⌛';
        const testoStato = isConfermata ? 'Confermato' : 'In attesa di conferma';
        const nomiServizi = b.servizi.length > 0 ? b.servizi.join(' + ') : 'Servizio personalizzato';

        return `
            <div class="booking-card" style="background: rgba(255,255,255,0.05); padding: 20px; border-radius: 8px; margin-bottom: 15px; border-left: 2px solid ${isConfermata ? 'var(--gold)' : '#555'}; ${!isConfermata ? 'opacity: 0.8;' : ''}">
                <span class="status-badge" style="font-size: 0.7rem; text-transform: uppercase; letter-spacing: 1px; color: ${isConfermata ? 'var(--gold)' : '#a6a6a6'}">
                    ${icona} ${testoStato}
                </span>
                <div class="booking-date" style="font-size: 1.1rem; margin: 10px 0; font-weight: 300;">
                    ${formattaDataOra(b.data_ora)}
                </div>
                <div class="booking-service" style="color: var(--gold); letter-spacing: 1px; font-size: 0.9rem; line-height: 1.4;">
                    ${nomiServizi}
                </div>
                ${b.note ? `<div class="booking-notes" style="font-size: 0.75rem; margin-top: 10px; opacity: 0.6;">"${b.note}"</div>` : ''}
            </div>
        `;
    }).join('');
}

function formattaDataOra(stringaData) {
    // Leggiamo i valori numerici alla lettera, senza conversioni di fuso orario
    // (stesso comportamento del gestionale desktop)
    const match = String(stringaData || '').match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (!match) return stringaData;

    const [, , mese, giorno, ore, minuti] = match;
    const mesiIt = ['gennaio','febbraio','marzo','aprile','maggio','giugno',
                    'luglio','agosto','settembre','ottobre','novembre','dicembre'];

    const dataLeggibile = `${parseInt(giorno)} ${mesiIt[parseInt(mese) - 1]}`;
    return `${dataLeggibile} — ore ${ore}:${minuti}`;
}