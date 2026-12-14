// --- GENERATORE CODICE UNIVOCO ---
function generaCodiceCloud() {
    const caratteri = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let risultato = '';
    for (let i = 0; i < 6; i++) {
        risultato += caratteri.charAt(Math.floor(Math.random() * caratteri.length));
    }
    return `NS-${risultato}`;
}

// --- HELPER PER WHATSAPP ---
const PercorsiHelper = {
    formatWA(data) {
        const { nome, cognome, email, telefono, selezioni, dataVal, oraVal, note } = data;

        const listaServizi = selezioni
            .map(s => `  • ${s.qty}x ${s.servizio}`)
            .join('\n');

        const testo = `✨ *NUOVA RICHIESTA PERCORSO ENJOY* ✨\n\n` +
                    `👤 *Cliente:* ${nome} ${cognome}\n` +
                    `📞 *Tel. Registrato:* ${telefono || 'Non indicato'}\n` +
                    `📧 *Email:* ${email}\n\n` +
                    `📅 *Data inizio desiderata:* ${dataVal}\n` +
                    `⏰ *Ora:* ${oraVal}\n\n` +
                    `💇‍♀️ *Servizi nel Percorso:*\n${listaServizi}\n\n` +
                    (note ? `📝 *Note:* _${note}_\n` : "") +
                    `\n_Richiesta inviata dall'App Enjoy_`;

        return encodeURIComponent(testo);
    },

    async invia(supabase, { session, profilo, record, numeroWA, dataVal, oraVal, noteVal, selezioni }) {
        // 1. Salva su Supabase
        const { error } = await supabase.from('richieste_percorsi').insert([record]);
        if (error) throw new Error("Errore database: " + error.message);

        // 2. Prepara messaggio WhatsApp
        const messaggio = this.formatWA({
            nome: profilo.nome || "Cliente",
            cognome: profilo.cognome || "",
            email: profilo.email || session.user.email,
            telefono: profilo.telefono || "",
            selezioni: selezioni,
            dataVal,
            oraVal,
            note: noteVal
        });

        // 3. Apri WhatsApp (da togliere con l'anno nuovo: la richiesta arriva già nel gestionale)
        window.open(`https://wa.me/${numeroWA}?text=${messaggio}`, '_blank');
        return true;
    }
};

// --- REGOLE DEL PERCORSO ---
const MINIMO_PIEGHE = 2;
const MASSIMO_PER_SERVIZIO = 20;

// Validità mostrata alla cliente: da 2 a 4 pieghe 30 giorni, dalla 5ª +7 giorni per piega.
// (Informativa: la durata vera la imposta il salone all'attivazione.)
function giorniValidita(pieghe) {
    return pieghe <= 4 ? 30 : 30 + (pieghe - 4) * 7;
}

function eCategoriaPiega(cat) {
    return String(cat || '').toLowerCase().includes('piega');
}

// Solo per la scritta: la foglia 🌿 dei servizi bio va davanti al nome ("🌿 Piante tintorie").
function etichettaCategoria(cat) {
    const testo = String(cat || '');
    return testo.includes('🌿') ? '🌿 ' + testo.replace(/🌿/g, '').trim() : testo;
}

// --- FINESTRA DEI SERVIZI (sale dal basso) ---
// Le liste dei servizi (con le caselle nascoste usate da validazione e invio) vivono nel "deposito"
// e vengono spostate nella finestra quando la cliente tocca una categoria.
let listaInFinestra = null;
let foglioApertoAlle = 0;   // momento dell'apertura: lo sfondo non chiude nei primi istanti

function apriFoglio(cat, lista) {
    if (listaInFinestra) chiudiFoglio();
    foglioApertoAlle = Date.now();
    document.getElementById('foglioTitolo').textContent = etichettaCategoria(cat);
    const corpo = document.getElementById('foglioCorpo');
    corpo.appendChild(lista);
    corpo.scrollTop = 0;
    listaInFinestra = lista;
    document.getElementById('foglioServizi').hidden = false;
    document.body.classList.add('foglio-aperto');
}

// "Respiro" dorato del riepilogo: si accende e si spegne una volta
function respiraRiepilogo() {
    const box = document.getElementById('pcRiepilogo');
    if (!box || box.hidden) return;
    box.classList.remove('respiro');
    void box.offsetWidth;            // riavvia l'animazione
    box.classList.add('respiro');
}

function chiudiFoglio() {
    if (listaInFinestra) {
        document.getElementById('pc-deposito').appendChild(listaInFinestra);
        listaInFinestra = null;
    }
    document.getElementById('foglioServizi').hidden = true;
    document.body.classList.remove('foglio-aperto');
}

document.addEventListener('DOMContentLoaded', async () => {
    const form = document.getElementById('percorsiForm');
    const welcomeUser = document.getElementById('welcome-user');
    const extraContainer = document.getElementById('servizi-extra-container');
    const deposito = document.getElementById('pc-deposito');
    const msg = document.getElementById('percorsoMessage');
    const btnRichiedi = document.getElementById('btnRichiedi');
    const riepilogo = document.getElementById('riepilogoTesto');
    const validitaInfo = document.getElementById('validitaInfo');

    // --- CONTROLLO LOGIN (con ritorno qui dopo l'accesso) ---
    const { data: { session } } = await _supabase.auth.getSession();
    if (!session) {
        try {
            sessionStorage.setItem('enjoyDopoLogin', JSON.stringify({ url: 'percorsi.html', t: Date.now() }));
        } catch (e) { }
        window.location.href = "index.html?auth=required";
        return;
    }

    btnRichiedi.disabled = true;

    // --- CHIUSURA DELLA FINESTRA: Conferma, ✕, tocco fuori, tasto Esc ---
    // Conferma: chiude la finestra della categoria e fa salire la finestra del riepilogo
    document.getElementById('btnConfermaFoglio').addEventListener('click', () => {
        chiudiFoglio();
        apriFoglioRiepilogo();
    });

    // ---------- Finestra del riepilogo ----------
    const foglioRiep = document.getElementById('foglioRiepilogo');
    let riepApertoAlle = 0;

    function apriFoglioRiepilogo() {
        const box = document.getElementById('pcRiepilogo');
        if (!box || box.hidden) return;            // niente di scelto: niente riepilogo

        // Stesse righe e stesso piede del riquadro nella pagina (già aggiornati)
        document.getElementById('riepFoglioRighe').innerHTML = document.getElementById('pcRiepRighe').innerHTML;
        document.getElementById('riepFoglioPiede').innerHTML = document.getElementById('pcRiepPiede').innerHTML;

        let pieghe = 0;
        document.querySelectorAll('.qty-piega').forEach(i => pieghe += parseInt(i.value) || 0);
        const mancano = MINIMO_PIEGHE - pieghe;
        const msgEl = document.getElementById('riepFoglioMsg');
        const linkData = document.getElementById('btnScegliData');

        if (mancano > 0) {
            msgEl.className = 'pc-riep-msg manca';
            msgEl.textContent = mancano === 1 ? 'Ancora 1 piega da scegliere' : `Ancora ${mancano} pieghe da scegliere`;
            linkData.hidden = true;
        } else {
            msgEl.className = 'pc-riep-msg';
            msgEl.innerHTML = '<em>Il tuo percorso sta prendendo forma.</em>' +
                'Aggiungi i trattamenti che lo rendono davvero tuo: è nei dettagli che il risultato diventa speciale. ' +
                'Oppure, se è già come lo desideri, scegli quando iniziare.';
            linkData.hidden = false;
        }

        riepApertoAlle = Date.now();
        foglioRiep.hidden = false;
        document.body.classList.add('foglio-aperto');
    }

    function chiudiFoglioRiepilogo() {
        foglioRiep.hidden = true;
        document.body.classList.remove('foglio-aperto');
        respiraRiepilogo();
    }

    document.getElementById('btnArricchisci').addEventListener('click', () => {
        chiudiFoglioRiepilogo();
        document.getElementById('servizi-extra-container').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    document.getElementById('btnChiudiRiep').addEventListener('click', chiudiFoglioRiepilogo);
    document.getElementById('btnScegliData').addEventListener('click', () => {
        chiudiFoglioRiepilogo();
        document.getElementById('data').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    // Tocco su una riga del riepilogo nella finestra: apre la sua categoria per correggere
    document.getElementById('riepFoglioRighe').addEventListener('click', e => {
        const riga = e.target.closest('[data-cat]');
        if (riga && listePerCategoria[riga.dataset.cat]) {
            foglioRiep.hidden = true;
            apriFoglio(riga.dataset.cat, listePerCategoria[riga.dataset.cat]);
        }
    });
    // Tocco fuori: chiude (solo se il tocco inizia e finisce sullo sfondo, non subito dopo l'apertura)
    let toccoSfondoRiep = false;
    foglioRiep.addEventListener('pointerdown', e => { toccoSfondoRiep = (e.target === foglioRiep); });
    foglioRiep.addEventListener('click', e => {
        const appenaAperto = Date.now() - riepApertoAlle < 500;
        if (e.target === foglioRiep && toccoSfondoRiep && !appenaAperto) chiudiFoglioRiepilogo();
        toccoSfondoRiep = false;
    });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !foglioRiep.hidden) chiudiFoglioRiepilogo();
    });
    document.getElementById('btnChiudiFoglio').addEventListener('click', chiudiFoglio);
    // Tocco sullo sfondo scuro: chiude solo se il tocco INIZIA e FINISCE sullo sfondo
    // e non subito dopo l'apertura (evita che il primo "+" chiuda la finestra mentre sale)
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
        if (e.key === 'Escape' && listaInFinestra) chiudiFoglio();
    });

    // --- RECUPERO PROFILO (con Telefono) ---
    const { data: profilo } = await _supabase
        .from('profiles')
        .select('nome, cognome, email, telefono')
        .eq('id', session.user.id)
        .single();

    if (profilo && welcomeUser) welcomeUser.innerText = `Benvenuta, ${profilo.nome}`;

    // --- CARICAMENTO SERVIZI ---
    const { data: servizi } = await _supabase.from('services').select('*').eq('visibile', true).order('categoria');
    const listePerCategoria = {};   // categoria -> lista dei servizi (per riaprire la finestra dal riepilogo)

    if (servizi && extraContainer) {
        extraContainer.innerHTML = "";
        const tutte = [...new Set(servizi.map(s => s.categoria))]
            .filter(cat => cat !== 'Detersione');                      // Lo Shampoo si aggancia da solo alle Pieghe

        // Pieghe per prime (a tutta larghezza, come prima); poi due colonne:
        // a sinistra le categorie bio (quelle con 🌿), a destra le altre.
        const pieghe = tutte.filter(c => eCategoriaPiega(c));
        const bio = tutte.filter(c => !eCategoriaPiega(c) && String(c).includes('🌿'));
        const altre = tutte.filter(c => !eCategoriaPiega(c) && !String(c).includes('🌿'));
        const categorie = [...pieghe];
        for (let i = 0; i < Math.max(bio.length, altre.length); i++) {
            categorie.push(bio[i] ?? null, altre[i] ?? null);
        }

        categorie.forEach(cat => {
            // Casella vuota per tenere allineate le due colonne
            if (cat === null) {
                const vuoto = document.createElement('span');
                vuoto.setAttribute('aria-hidden', 'true');
                extraContainer.appendChild(vuoto);
                return;
            }
            const isCatPiega = eCategoriaPiega(cat);

            // Riquadro della categoria: nome + contatore
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pc-catbtn' + (isCatPiega ? ' piega' : '');

            const nomeCat = document.createElement('span');
            nomeCat.textContent = (isCatPiega ? '✦ ' : '') + etichettaCategoria(cat);

            const info = document.createElement('span');
            info.className = 'pc-cat-info';
            info.dataset.cat = cat;

            btn.appendChild(nomeCat);
            btn.appendChild(info);

            // Lista dei servizi della categoria: un servizio per riga con – / +
            const lista = document.createElement('div');
            lista.className = 'pc-lista';

            servizi.filter(s => s.categoria === cat).forEach(s => {
                const isPiega = eCategoriaPiega(s.categoria);

                const row = document.createElement('div');
                row.className = 'pc-row';

                const nome = document.createElement('span');
                nome.textContent = s.nome_servizio;
                // Descrizione semplice del servizio (colonna services.descrizione)
                const testoDescr = String(s.descrizione || '').trim();
                if (testoDescr) {
                    const descr = document.createElement('small');
                    descr.className = 'pc-descr';
                    descr.textContent = testoDescr;
                    nome.appendChild(descr);
                }

                const step = document.createElement('span');
                step.className = 'pc-step';

                const meno = document.createElement('button');
                meno.type = 'button';
                meno.className = 'pc-sb';
                meno.textContent = '–';
                meno.setAttribute('aria-label', 'Togli ' + s.nome_servizio);
                meno.disabled = true;

                const numero = document.createElement('span');
                numero.className = 'pc-n zero';
                numero.textContent = '0';

                const piu = document.createElement('button');
                piu.type = 'button';
                piu.className = 'pc-sb piu';
                piu.textContent = '+';
                piu.setAttribute('aria-label', 'Aggiungi ' + s.nome_servizio);

                // Casella numerica di sempre (nascosta): la usano validazione e invio
                const input = document.createElement('input');
                input.type = 'number';
                input.name = 'servizio-qty';
                input.className = isPiega ? 'qty-input qty-piega' : 'qty-input';
                input.dataset.nome = s.nome_servizio;
                input.dataset.id = s.id;
                input.dataset.cat = cat;
                input.value = '';
                input.min = '0';
                input.readOnly = true;
                input.tabIndex = -1;

                function cambia(delta) {
                    let v = (parseInt(input.value) || 0) + delta;
                    v = Math.max(0, Math.min(v, MASSIMO_PER_SERVIZIO));
                    input.value = v > 0 ? String(v) : '';
                    numero.textContent = String(v);
                    numero.classList.toggle('zero', v === 0);
                    meno.disabled = v === 0;
                    piu.disabled = v >= MASSIMO_PER_SERVIZIO;
                    input.dispatchEvent(new Event('input', { bubbles: true }));
                }

                meno.addEventListener('click', () => cambia(-1));
                piu.addEventListener('click', () => cambia(+1));

                step.appendChild(meno);
                step.appendChild(numero);
                step.appendChild(piu);

                row.appendChild(nome);
                row.appendChild(step);
                row.appendChild(input);
                lista.appendChild(row);
            });

            deposito.appendChild(lista);
            listePerCategoria[cat] = lista;
            btn.addEventListener('click', () => apriFoglio(cat, lista));
            extraContainer.appendChild(btn);
        });
    }

    // --- RIEPILOGO E VALIDAZIONE ---
    const validaPercorso = () => {
        let totalePieghe = 0;
        let totaleServizi = 0;
        const perCategoria = {};

        document.querySelectorAll('input[name="servizio-qty"]').forEach(input => {
            const q = parseInt(input.value) || 0;
            totaleServizi += q;
            if (input.classList.contains('qty-piega')) totalePieghe += q;
            const cat = input.dataset.cat;
            perCategoria[cat] = (perCategoria[cat] || 0) + q;
        });

        const minimoOk = totalePieghe >= MINIMO_PIEGHE;
        const mancano = MINIMO_PIEGHE - totalePieghe;

        // Contatore in ogni riquadro di categoria (il minimo pieghe si mostra una volta sola, nel riquadro sopra)
        document.querySelectorAll('.pc-cat-info').forEach(info => {
            const cat = info.dataset.cat;
            const q = perCategoria[cat] || 0;
            if (eCategoriaPiega(cat)) {
                info.textContent = q > 0 ? (q === 1 ? '1 scelta' : `${q} scelte`) : '';
            } else {
                info.textContent = q > 0 ? (q === 1 ? '1 scelto' : `${q} scelti`) : '';
            }
            info.classList.remove('manca');
            const riquadro = info.closest('.pc-catbtn');
            if (riquadro) riquadro.classList.toggle('con-scelta', q > 0);
        });

        // Stato della regola pieghe (tutte le categorie di piega insieme)
        const statoPieghe = document.getElementById('pcStatoPieghe');
        if (statoPieghe) {
            statoPieghe.textContent = minimoOk
                ? `✓ ${totalePieghe} pieghe scelte`
                : (mancano === 1 ? 'Ancora 1 piega da scegliere' : `Ancora ${mancano} pieghe da scegliere`);
            statoPieghe.classList.toggle('ok', minimoOk);
        }

        // Striscia di riepilogo in basso
        if (riepilogo) {
            if (totaleServizi === 0) {
                riepilogo.textContent = 'Scegli almeno 2 pieghe';
            } else {
                // Ogni visita in salone ha una piega: visite = pieghe
                const parteVisite = totalePieghe === 1 ? '1 visita' : `${totalePieghe} visite`;
                const parteServizi = totaleServizi === 1 ? '1 servizio' : `${totaleServizi} servizi`;
                riepilogo.innerHTML = `${parteVisite} · ${parteServizi} ` + (minimoOk
                        ? '<span class="ok">✓</span>'
                        : `<span class="ko">· ${mancano === 1 ? 'manca 1 piega' : `mancano ${mancano} pieghe`}</span>`);
            }
        }

        // Riepilogo dettagliato "Il tuo percorso" (servizi scelti con quantità; lo shampoo è automatico e non si mostra)
        const boxRiep = document.getElementById('pcRiepilogo');
        const righeRiep = document.getElementById('pcRiepRighe');
        const piedeRiep = document.getElementById('pcRiepPiede');
        if (boxRiep && righeRiep && piedeRiep) {
            const conConsulenza = !!document.getElementById('consulenza')?.checked;
            righeRiep.innerHTML = '';

            const aggiungiRiga = (nomeServ, qta, cat) => {
                const riga = document.createElement('div');
                riga.className = 'pc-riep-riga';
                if (cat) riga.dataset.cat = cat;
                const n = document.createElement('span');
                n.textContent = nomeServ;
                const q = document.createElement('b');
                q.textContent = qta + '×';
                riga.appendChild(n);
                riga.appendChild(q);
                righeRiep.appendChild(riga);
            };

            if (conConsulenza) aggiungiRiga('Consulenza sensoriale', 1, null);
            document.querySelectorAll('input[name="servizio-qty"]').forEach(input => {
                const q = parseInt(input.value) || 0;
                if (q > 0) aggiungiRiga(input.dataset.nome, q, input.dataset.cat);
            });

            boxRiep.hidden = !(conConsulenza || totaleServizi > 0);

            const parteVisite = totalePieghe === 1 ? '1 visita' : `${totalePieghe} visite`;
            piedeRiep.innerHTML = minimoOk
                ? `${parteVisite} · validità ${giorniValidita(totalePieghe)} giorni`
                : `${parteVisite} · <span class="ko">${mancano === 1 ? 'manca 1 piega' : `mancano ${mancano} pieghe`}</span>`;
        }

        // Validità del percorso
        if (validitaInfo) {
            validitaInfo.innerHTML = `Minimo 2 visite (una piega per visita) · validità del percorso: <b>${giorniValidita(totalePieghe)} giorni</b> dall'attivazione`;
        }

        btnRichiedi.disabled = !minimoOk;
        if (msg) msg.textContent = '';
    };

    // Le caselle stanno nella finestra o nel deposito: ascoltiamo su tutta la pagina
    document.addEventListener('input', e => {
        if (e.target && e.target.name === 'servizio-qty') validaPercorso();
    });
    // La consulenza compare anche nel riepilogo
    document.getElementById('consulenza')?.addEventListener('change', () => { validaPercorso(); respiraRiepilogo(); });
    // Tocco su una riga del riepilogo: riapre la finestra di quella categoria per correggere
    document.getElementById('pcRiepRighe')?.addEventListener('click', e => {
        const riga = e.target.closest('[data-cat]');
        if (riga && listePerCategoria[riga.dataset.cat]) apriFoglio(riga.dataset.cat, listePerCategoria[riga.dataset.cat]);
    });
    validaPercorso();

    // --- INVIO FORM (salvataggio identico a prima) ---
    form.onsubmit = async (e) => {
        e.preventDefault();

        btnRichiedi.disabled = true;
        btnRichiedi.innerText = "Invio...";

        const selezioni = [];
        document.querySelectorAll('input[name="servizio-qty"]').forEach(input => {
            if (parseInt(input.value) > 0) {
                selezioni.push({ servizio: input.dataset.nome, servizio_id: input.dataset.id, qty: input.value });
            }
        });

        if (document.getElementById('consulenza')?.checked) {
            selezioni.unshift({ servizio: "Consulenza Sensoriale", servizio_id: null, qty: 1 });
        }

        // Lo Shampoo è sempre incluso, agganciato automaticamente al numero di Pieghe
        let totalePieghe = 0;
        document.querySelectorAll('.qty-piega').forEach(input => totalePieghe += parseInt(input.value) || 0);
        if (totalePieghe > 0) {
            const shampooId = servizi.find(s => s.categoria === 'Detersione')?.id || null;
            selezioni.push({ servizio: "Shampoo", servizio_id: shampooId, qty: totalePieghe });
        }

        const dataVal = document.getElementById('data').value;
        const oraVal = document.getElementById('orario').value;
        const noteVal = document.getElementById('note').value;

        try {
            const codiceUnivoco = generaCodiceCloud();

            const record = {
                cliente_id: session.user.id,
                dettagli_percorso: {
                    servizi: selezioni,
                    data_inizio: dataVal,
                    ora_inizio: oraVal,
                    numero_visite: totalePieghe,
                    validita_giorni: giorniValidita(totalePieghe)
                },
                note: noteVal,
                cloud_request_id: codiceUnivoco
            };

            await PercorsiHelper.invia(_supabase, {
                session,
                profilo: profilo || { nome: "Cliente", email: session.user.email, telefono: "" },
                record,
                numeroWA: "390952165888",
                dataVal,
                oraVal,
                note: noteVal,
                selezioni
            });

            if (riepilogo) riepilogo.innerHTML = '<span class="ok">Richiesta inviata!</span>';
            msg.textContent = "Ti contatteremo presto con la proposta.";
            btnRichiedi.innerText = "Inviata ✓";

            setTimeout(() => { window.location.href = "il-mio-percorso.html"; }, 2500);

        } catch (error) {
            console.error(error);
            msg.textContent = "Errore durante l'invio. Riprova.";
            msg.style.color = "#e07a6a";
            btnRichiedi.disabled = false;
            btnRichiedi.innerText = "Invia richiesta";
        }
    };
});