// tour-passi.js
// Testi e passi del tour guidato. Per cambiare una frase basta modificarla qui.
// Va caricato PRIMA di tour.js.
//
// ENJOY_TOUR_PAGINE: quali tour ha ogni pagina
//   tour     = elenco dei tour della pagina, in ordine
//   pulsante = true per mostrare il "?" in alto a destra
//   attendi  = finestre della pagina che, se aperte, fanno aspettare il tour
//
// ENJOY_TOUR_PASSI: ogni tour ha
//   quando = zona che deve essere visibile perché il tour parta (null = subito)
//   passi  = target (zona da illuminare, null = scheda al centro), titolo, testo, fine (testo ultimo pulsante)
// Se una zona non c'è o è nascosta, quel passo viene saltato da solo.

window.ENJOY_TOUR_PAGINE = {
    'index.html': {
        tour: ['dashboard'],
        pulsante: false,           // nella dashboard c'è la voce di menu "Guida all'app"
        attendi: ['#enjoy-consenso']        
    },
    'prenotazione.html': {
        tour: ['prenotazione-1', 'prenotazione-2', 'prenotazione-3'],
        pulsante: true,
        attendi: ['#popupConsulenza', '#foglioServizi']
    },
    'il-mio-percorso.html': {
        tour: ['percorso'],
        pulsante: true
    },
    'percorsi.html': {
        tour: ['crea-percorso'],
        pulsante: true,
        attendi: ['#foglioServizi', '#foglioRiepilogo']
    },
    'pacchetti.html': {
        tour: ['pacchetti-lista', 'pacchetti-dettaglio'],
        pulsante: true
    },
    'appuntamenti.html': {
        tour: ['appuntamenti'],
        pulsante: true
    }
};

window.ENJOY_TOUR_PASSI = {

    // ======================== DASHBOARD ========================
    dashboard: {
        quando: null,
        passi: [
            {
                target: null,
                titolo: 'Benvenuta in Enjoy',
                testo: 'Sono Joyce e ti accompagno alla scoperta della tua app: in un minuto ti mostro tutto. Tocca Avanti.'
            },
            {
                target: '#dashSetup',
                titolo: 'Completa la tua app',
                testo: 'Attiva le notifiche e installa l’app: così non perdi promemoria e novità dal salone.'
            },
            {
                target: '.dash-quicklinks',
                audio: 'dashboard-4',
                titolo: 'Tutto a portata di tocco',
                testo: 'Richiedi il tuo appuntamento, scegli uno dei nostri pacchetti, crea il tuo percorso o raccontaci la tua esperienza.'            },
            {
                target: '#rebookSection',
                audio: 'dashboard-5',
                titolo: 'La tua ultima volta',
                testo: 'Vuoi rifare gli stessi servizi? Tocca Riprenota.'
            },
            {
                target: '#enjoy-nav',
                audio: 'dashboard-6',
                titolo: 'Sempre a portata di mano',
                                testo: 'Qui in basso, in ogni pagina, trovi i tuoi appuntamenti, il tuo percorso, le notifiche e il pulsante dorato per richiedere un appuntamento: giorno e orario te li confermiamo noi.'},
            {
                target: '#btnMenu',
                audio: 'dashboard-7',
                titolo: 'Il menu',
                testo: 'Qui trovi orari, dove siamo, assistenza. E puoi rivedere questa guida quando vuoi.',
                fine: 'Ho capito'
            }
        ]
    },

    // ======================== PRENOTAZIONE: FASE 1 ========================
    'prenotazione-1': {
        quando: '#passo1',
        passi: [
            {
                target: '#stepper',
                titolo: 'Il tuo rituale, in tre gesti',
                testo: 'Scegli il servizio, completa il tuo rituale e proponi quando venire da noi.'
            },
            {
                target: '#boxConsulenza',
                titolo: 'La consulenza',
                testo: 'È il cuore del nostro metodo: insieme ascoltiamo cute e capelli e scegliamo solo ciò che è davvero giusto per te.'
            },
            {
                target: '#bloccoPercorso',
                titolo: 'Il tuo percorso',
                testo: 'I servizi con ★ ti aspettano già nel tuo percorso: qui vedi quanti ne hai ancora a disposizione.'
            },
            {
                target: '#griglia-categorie',
                titolo: 'Componi il tuo rituale',
                testo: 'Tocca una categoria: si apre l’elenco dei servizi, scegli quello che desideri e conferma. Ripeti per ogni categoria che vuoi aggiungere, per esempio colore, trattamento, taglio e piega. Il ✓ ti indica le categorie già scelte.'
            },
            {
                target: '#btnAvanti1',
                titolo: 'Avanti',
                testo: 'Quando sei pronta, prosegui: ti accompagneremo nel completare il tuo rituale.'
            }
        ]
    },

    // ======================== PRENOTAZIONE: FASE 2 ========================
    'prenotazione-2': {
        quando: '#passo2',
        passi: [
            {
                target: '#carteRituale .carta',
                titolo: 'Il tuo rituale su misura',
                testo: 'Abbiamo selezionato un servizio per te. Se senti che i tuoi capelli meritano qualcosa in più, dove trovi più proposte concediti l’esperienza che li porta oltre.'
            },
            {
                target: '#zonaPlus',
                titolo: 'Un tocco in più',
                testo: 'Se desideri concederti qualcosa di speciale, aggiungilo con un tocco.'
            },
            {
                target: '#passo2 .nota-trasparenza',
                titolo: 'Trasparenza',
                testo: 'Prezzi e dettagli li definiamo insieme in salone, sui tuoi capelli: nessuna sorpresa.'
            }
        ]
    },

    // ======================== PRENOTAZIONE: FASE 3 ========================
    'prenotazione-3': {
        quando: '#passo3',
        passi: [
            {
                target: '#passo3 .input-group',
                titolo: 'Proponi giorno e orario',
                testo: 'Scegli il giorno e l’orario che preferisci: è una proposta, te li confermiamo noi.'                
            },
            {
                target: '#passo3 .note-container',
                titolo: 'I tuoi desideri',
                testo: 'C’è qualcosa che dobbiamo sapere per renderti l’esperienza perfetta? Scrivilo qui.'
            },
            {
                target: '#btnPrenota',
                titolo: 'La tua richiesta di appuntamento',
                testo: 'Toccando «Invia la richiesta al salone», la tua richiesta arriva direttamente da noi. Si aprirà WhatsApp con il messaggio già pronto: inviacelo, e ti confermeremo noi giorno e orario.'            }
        ]
    },

    // ======================== IL MIO PERCORSO ========================
    // Un solo tour: ogni cliente vede solo i passi della sua situazione
    // (proposta, percorso in corso, nessun percorso, richiesta in attesa).
    // Parte quando i dati sono caricati (la scheda Completati si riempie).
    percorso: {
        quando: '#storico-percorsi-container > *',
        passi: [
            {
                target: '#proposta-container .proposta-nuova',
                titolo: 'Una proposta pensata per te',
                testo: 'Abbiamo preparato il tuo percorso su misura: scopri cosa comprende e, se ti piace, accettalo con un tocco.'
            },
            {
                target: '#percorso-attivo-container .hero-ring',
                titolo: 'Presenze disponibili',
                testo: 'Il cerchio ti mostra quante presenze ti restano e fino a quando il tuo percorso è valido.'
            },
            {
                target: '#percorso-attivo-container .servizio-riga',
                titolo: 'I tuoi servizi',
                testo: 'I puntini pieni sono i servizi già goduti, quelli vuoti ti aspettano.'
            },
            {
                target: '#percorso-attivo-container .btn-primario',
                titolo: 'Richiedi i tuoi servizi',
                testo: 'Da qui richiedi il prossimo appuntamento: i servizi del tuo percorso li riconosci dalla ★.'                
            },
            {
                target: '#percorso-vuoto-container .btn-primario',
                titolo: 'I nostri pacchetti',
                testo: 'Rituali già composti dal salone: scegli quello che fa per te.'
            },
            {
                target: '#percorso-vuoto-container .btn-secondario',
                titolo: 'Crea il tuo percorso',
                testo: 'Componi tu i servizi che desideri e inviaci la richiesta: ti prepareremo una proposta su misura.'
            },
            {
                target: '#percorso-vuoto-container .chip',
                titolo: 'La tua richiesta',
                testo: 'Qui vedi a che punto siamo: ti avviseremo appena il tuo percorso è pronto.'
            },
            {
                target: '.tabs',
                titolo: 'Il tuo storico',
                testo: 'Qui ritrovi i percorsi conclusi e tutte le richieste che ci hai inviato.'
            }
        ]
    },

    // ======================== CREA IL TUO PERCORSO ========================
    // Parte quando i riquadri delle categorie sono caricati.
    'crea-percorso': {
        quando: '#servizi-extra-container .pc-catbtn',
        passi: [
            {
                target: '.pc-pacchetti',
                titolo: 'Un percorso già pronto',
                testo: 'Se preferisci, scegli uno dei rituali già composti dal salone.'
            },
            {
                target: '.pc-consulenza',
                titolo: 'La consulenza',
                testo: 'Aggiungila se desideri che ascoltiamo insieme cute e capelli prima di iniziare.'
            },
            {
                target: '.pc-nota-pieghe',
                titolo: 'Una piega per ogni visita',
                testo: 'Ogni visita comprende una piega: scegline almeno due, anche di tipo diverso.'
            },
            {
                target: '#servizi-extra-container',
                titolo: 'Componi il tuo rituale',
                testo: 'Tocca una categoria, scegli i servizi e quante volte li desideri con + e −, poi conferma.'
            },
            {
                target: '#percorsiForm .pc-grid',
                titolo: 'Quando iniziare',
                testo: 'Indicaci da quando vorresti cominciare: lo definiremo insieme.'
            },
            {
                target: '.pc-bar',
                titolo: 'La tua richiesta',
                testo: 'Qui vedi il riepilogo. Toccando «Invia richiesta» la richiesta arriva direttamente in salone e si apre WhatsApp con il messaggio pronto: inviacelo. Ti prepareremo una proposta su misura, che troverai in «Il mio percorso».'
            }
        ]
    },

    // ======================== PACCHETTI: ELENCO ========================
    'pacchetti-lista': {
        quando: '#elenco-pacchetti .pack-card',
        passi: [
            {
                target: '#elenco-pacchetti .pack-card',
                titolo: 'I nostri pacchetti',
                testo: 'Rituali già composti dal salone, con i servizi e le visite incluse. Tocca un pacchetto per scoprire cosa comprende.'
            },
            {
                target: '#elenco-pacchetti .pack-badge',
                titolo: 'Pensato per te',
                testo: 'Questo pacchetto l’abbiamo preparato apposta per te: lo vedi solo tu.'
            }
        ]
    },

    // ======================== PACCHETTI: DETTAGLIO ========================
    'pacchetti-dettaglio': {
        quando: '#vista-dettaglio',
        passi: [
            {
                target: '#det-servizi',
                titolo: 'Cosa comprende',
                testo: 'Ecco i servizi inclusi e quante volte potrai goderne.'
            },
            {
                target: '#pacchettoForm .input-group',
                titolo: 'Quando iniziare',
                testo: 'Indicaci da quando vorresti attivare il tuo pacchetto.'
            },
            {
                target: '#btnAttiva',
                titolo: 'La tua richiesta',
                testo: 'Toccando «Attiva pacchetto» la richiesta arriva direttamente in salone e si apre WhatsApp con il messaggio pronto: inviacelo. Lo attiveremo noi e lo ritroverai in «Il mio percorso».'
            }
        ]
    },

    // ======================== I MIEI APPUNTAMENTI ========================
    // Parte quando i dati sono caricati (la zona "ultime visite" si riempie).
    appuntamenti: {
        quando: '#container-past > *',
        passi: [
            {
                target: '#container-future .ap-hero',
                titolo: 'Il tuo prossimo appuntamento',
                testo: 'Qui trovi giorno, ora e servizi. «In attesa di conferma» significa che abbiamo ricevuto la tua richiesta: quando la confermiamo, diventa «Confermato».'
            },
            {
                target: '#container-future .ap-chiama',
                titolo: 'Spostare o annullare',
                testo: 'Per cambiare un appuntamento chiamaci: preferiamo sentirti di persona.'
            },
            {
                target: '#container-future .ap-vuoto a',
                titolo: 'Il tuo prossimo momento',
                testo: 'Non hai appuntamenti in programma: da qui puoi richiederne uno quando desideri.'
                },
            {
                target: '#container-past .ap-rp',
                titolo: 'Riprenota con un tocco',
                testo: 'Vuoi rifare gli stessi servizi di una visita? Tocca Riprenota: li ritroverai già scelti.'
            }
        ]
    }

};