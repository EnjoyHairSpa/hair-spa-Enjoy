// =========================================================
// SLOT MACHINE PREMI - Integrazione con il flusso reale di prenotazione
// =========================================================
// IMPORTANTE: in questa versione la prenotazione BASE viene già inviata
// (bookings + WhatsApp) PRIMA di chiamare questa funzione, in prenotazione.js.
// Questo popup gestisce SOLO l'eventuale aggiunta del premio vinto come
// riga extra, così la prenotazione è sempre al sicuro qualsiasi cosa
// faccia la cliente durante lo spin (chiusura pagina compresa).

async function apriPopupSlot(ctx) {
    const {
        risultatoPaniere, mappaServizi, session,
        codiceUnivoco, dataOraISO, datiPerWhatsApp, onCompletato, onErrore
    } = ctx;

    const overlay = document.getElementById('slotOverlay');
    const rulli = [
        document.getElementById('rullo1'),
        document.getElementById('rullo2'),
        document.getElementById('rullo3')
    ];
    const risultatoEl = document.getElementById('slotRisultato');
    const confermaEl = document.getElementById('slotConferma');
    const pulsantiIniziali = overlay.querySelector('.slot-pulsanti');

    // Reset stato visivo del popup
    risultatoEl.classList.add('nascosto');
    confermaEl.classList.add('nascosto');
    confermaEl.innerHTML = '';
    pulsantiIniziali.classList.remove('nascosto');
    rulli.forEach(r => r.innerHTML = creaBadgeSlot(SLOT_ICONE_RICCO.genericoRegalo, 100));

    overlay.classList.remove('nascosto');

    const audioGiro = new Audio('slot.mp3');
    audioGiro.loop = true;
    const audioVincita = new Audio('win.mp3');

    const btnGira = document.getElementById('btnGira');
    btnGira.disabled = false;
    btnGira.innerText = "GIRA";

    // Rimuoviamo eventuali listener precedenti clonando il pulsante
    const btnGiraNuovo = btnGira.cloneNode(true);
    btnGira.parentNode.replaceChild(btnGiraNuovo, btnGira);

    btnGiraNuovo.addEventListener('click', () => {
        btnGiraNuovo.disabled = true;
        btnGiraNuovo.innerText = "STA GIRANDO...";

        audioGiro.currentTime = 0;
        audioGiro.play();

        eseguiSlot(risultatoPaniere.premi, rulli, mappaServizi, async (esito) => {
            audioGiro.pause();
            audioGiro.currentTime = 0;

            if (esito.vinto) {
                audioVincita.currentTime = 0;
                audioVincita.play();
            }

            await gestisciEsitoSlot(esito);
        });
    });

    // --- GESTIONE ESITO: mostra testo + pulsanti giusti ---
    async function gestisciEsitoSlot(esito) {
        pulsantiIniziali.classList.add('nascosto');

        if (esito.vinto) {
            // Solo testo per la cliente: il buono è uno SCONTO sul servizio vinto (non il prezzo).
            // Importo all'italiana: 20 € oppure 12,50 €
            const valoreNum = Number(esito.valore_buono) || 0;
            const importoBuono = (Number.isInteger(valoreNum) ? String(valoreNum) : valoreNum.toFixed(2).replace('.', ',')) + ' €';
            risultatoEl.innerHTML =
                `🎁 <strong>Hai vinto un buono sconto di ${importoBuono}</strong><br>` +
                `da usare su <strong>${esito.nome_servizio}</strong> nel tuo appuntamento`;
            confermaEl.innerHTML = `
                <p class="slot-risultato">Vuoi aggiungere ${esito.nome_servizio} a questo appuntamento, con il tuo sconto?</p>
                <div class="slot-pulsanti">
                    <button class="slot-btn slot-btn-principale" id="btnConfermaSi">SÌ, AGGIUNGI</button>
                    <button class="slot-btn" id="btnConfermaNo">NO, GRAZIE</button>
                </div>
            `;

            document.getElementById('btnConfermaSi').addEventListener('click', () =>
                completaConEsito(esito, true));
            document.getElementById('btnConfermaNo').addEventListener('click', () =>
                completaConEsito(esito, false));

            risultatoEl.classList.remove('nascosto');
            confermaEl.classList.remove('nascosto');

        } else {
            // La prenotazione è già stata inviata prima dello spin: qui non c'è
            // più nulla di cui preoccuparsi, apriamo WhatsApp (senza premio) e chiudiamo.
            risultatoEl.innerHTML =
                `Ci sei andata vicino!<br>Al prossimo appuntamento sarai più fortunata.`;
            risultatoEl.classList.remove('nascosto');

            // L'invito si consuma subito (come prima, ma senza aspettare)
            if (risultatoPaniere.invitoId) {
                try {
                    await _supabase.rpc('consuma_invito_slot', { invito_id: risultatoPaniere.invitoId });
                } catch (e) { console.error('Invito slot:', e); }
            }

            // WhatsApp si apre con il tocco della cliente: così i browser non lo bloccano
            confermaEl.innerHTML = `
                <div class="slot-pulsanti">
                    <button class="slot-btn slot-btn-principale" id="btnInviaWA">INVIA SU WHATSAPP</button>
                </div>
            `;
            confermaEl.classList.remove('nascosto');

            document.getElementById('btnInviaWA').addEventListener('click', () => {
                window.BookingHelper.apriWhatsApp(datiPerWhatsApp);
                overlay.classList.add('nascosto');
                onCompletato();
            });
        }
    }

    // --- COMPLETAMENTO: salva vincita + eventuale riga extra (prenotazione base già inviata) ---
    async function completaConEsito(esito, accettato) {
        try {
            // Salva sempre la vincita, accettata o rifiutata (rete di sicurezza)
            const { error: errorVincita } = await _supabase.from('vincite_clienti').insert({
                cliente_id: session.user.id,
                cloud_request_id: codiceUnivoco,
                paniere_id: risultatoPaniere.paniere.id,
                servizio_id: esito.servizio_id,
                valore_buono: esito.valore_buono,
                stato: accettato ? 'vinto' : 'rifiutato'
            });

            if (errorVincita) throw new Error("Errore salvataggio vincita: " + errorVincita.message);

            if (accettato) {
                // Aggiunge il servizio vinto come riga extra alla prenotazione già esistente
                const { error: errorRiga } = await _supabase.from('bookings').insert({
                    cliente_id: session.user.id,
                    servizio_id: esito.servizio_id,
                    guid_locale: '',
                    data_ora: dataOraISO,
                    note: `PREMIO SLOT - Buono € ${esito.valore_buono.toFixed(2)}`,
                    cloud_request_id: codiceUnivoco
                });

                if (errorRiga) throw new Error("Errore aggiunta servizio vinto: " + errorRiga.message);
            }

            const premioVintoTesto = accettato
                ? `HA VINTO: ${esito.nome_servizio} — Buono € ${esito.valore_buono.toFixed(2)}`
                : null;

            if (risultatoPaniere.invitoId) {
                await _supabase.rpc('consuma_invito_slot', { invito_id: risultatoPaniere.invitoId });
            }

            window.BookingHelper.apriWhatsApp({ ...datiPerWhatsApp, premioVintoTesto });

            overlay.classList.add('nascosto');
            onCompletato();

        } catch (error) {
            overlay.classList.add('nascosto');
            onErrore(error);
        }
    }
}