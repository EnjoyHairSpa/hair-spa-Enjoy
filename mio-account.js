// mio-account.js
// Pagina "Il mio account": dati (lettura/modifica come prima), consenso promozionale,
// cambio password, privacy, esci, richiesta di eliminazione dell'account.
// Supabase: profiles (lettura/aggiornamento come prima), RPC imposta_consenso(p_consenso),
// RPC richiedi_cancellazione() (salva la richiesta in richieste_cancellazione).

const NUMERO_WA_SALONE = "390952165888";
const URL_RESET_PASSWORD = 'https://enjoyhairspa.github.io/hair-spa-Enjoy/reset-password.html';

let profiloCorrente = null;
let utenteCorrente = null;

function esc(valore) {
  return String(valore ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function iniziali(nome, cognome) {
  const a = String(nome || '').trim().charAt(0);
  const b = String(cognome || '').trim().charAt(0);
  return (a + b).toUpperCase() || '✦';
}

// "2026-03-14" -> "14 marzo" (senza anno)
function compleanno(valore) {
  if (!valore) return '-';
  const p = String(valore).slice(0, 10).split('-');
  if (p.length !== 3) return '-';
  const d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
}

function clienteDa(valore) {
  if (!valore) return '';
  const d = new Date(valore);
  if (isNaN(d)) return '';
  return 'Cliente Enjoy da ' + d.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
}

// ---------- Caricamento ----------
async function caricaDatiAccount() {
  const { data: { user }, error: userError } = await _supabase.auth.getUser();

  if (userError || !user) {
    window.location.href = "index.html";
    return;
  }
  utenteCorrente = user;

  const container = document.getElementById('account-data');
  const { data: profilo, error: profiloError } = await _supabase
    .from('profiles')
    .select('nome, cognome, telefono, email, data_nascita, created_at, consenso_marketing')
    .eq('id', user.id)
    .single();

  if (profiloError || !profilo) {
    container.innerHTML = '<p class="acc-caricamento">Errore nel caricamento del profilo.</p>';
    console.error(profiloError);
    return;
  }

  profiloCorrente = profilo;
  renderIntestazione(profilo);
  renderModalitaLettura(profilo);
  renderConsenso(profilo);
}

function renderIntestazione(profilo) {
  document.getElementById('accIniziali').textContent = iniziali(profilo.nome, profilo.cognome);
  document.getElementById('accNome').textContent = `${profilo.nome ?? ''} ${profilo.cognome ?? ''}`.trim();
  document.getElementById('accDa').textContent = clienteDa(profilo.created_at);
}

// ---------- I tuoi dati (lettura e modifica come prima) ----------
function renderModalitaLettura(profilo) {
  const container = document.getElementById('account-data');
  container.innerHTML = `
    <div class="acc-riga"><span class="acc-chiave">Nome</span><span class="acc-valore">${esc(profilo.nome ?? '-')} ${esc(profilo.cognome ?? '')}</span></div>
    <div class="acc-riga"><span class="acc-chiave">Telefono</span><span class="acc-valore">${esc(profilo.telefono || '-')}</span></div>
    <div class="acc-riga"><span class="acc-chiave">Email</span><span class="acc-valore">${esc(profilo.email || '-')}</span></div>
    <div class="acc-riga"><span class="acc-chiave">Compleanno</span><span class="acc-valore">${esc(compleanno(profilo.data_nascita))}</span></div>
  `;
}

function renderModalitaModifica(profilo) {
  const container = document.getElementById('account-data');
  container.innerHTML = `
    <p class="acc-campo-etichetta">Nome</p>
    <input type="text" id="inputNome" class="auth-input" value="${esc(profilo.nome ?? '')}">

    <p class="acc-campo-etichetta">Cognome</p>
    <input type="text" id="inputCognome" class="auth-input" value="${esc(profilo.cognome ?? '')}">

    <p class="acc-campo-etichetta">Telefono</p>
    <input type="tel" id="inputTelefono" class="auth-input" value="${esc(profilo.telefono ?? '')}">

    <p class="acc-campo-etichetta">Email</p>
    <p class="acc-valore" style="margin:0; color:#8a8070;">${esc(profilo.email ?? '-')}</p>

    <p class="acc-campo-etichetta">Data di nascita</p>
    <input type="date" id="inputDataNascita" class="auth-input" value="${esc(profilo.data_nascita ?? '')}">
  `;
}

async function salvaModifiche() {
  const msg = document.getElementById('account-msg');

  const aggiornamento = {
    nome: document.getElementById('inputNome').value.trim(),
    cognome: document.getElementById('inputCognome').value.trim(),
    telefono: document.getElementById('inputTelefono').value.trim(),
    data_nascita: document.getElementById('inputDataNascita').value || null
  };

  const { error } = await _supabase
    .from('profiles')
    .update(aggiornamento)
    .eq('id', utenteCorrente.id);

  if (error) {
    msg.style.color = '#c0392b';
    msg.innerText = 'Errore nel salvataggio.';
    console.error(error);
    return;
  }

  msg.style.color = '';
  msg.innerText = 'Dati aggiornati ✓';

  profiloCorrente = { ...profiloCorrente, ...aggiornamento };
  renderIntestazione(profiloCorrente);
  renderModalitaLettura(profiloCorrente);

  document.getElementById('btnModifica').style.display = 'inline-block';
  document.getElementById('btnSalva').style.display = 'none';
}

// ---------- Consenso promozionale ----------
function renderConsenso(profilo) {
  const sw = document.getElementById('swConsenso');
  sw.checked = profilo.consenso_marketing === true;
  sw.disabled = false;
}

async function cambiaConsenso() {
  const sw = document.getElementById('swConsenso');
  const msg = document.getElementById('consenso-msg');
  const scelta = sw.checked;
  sw.disabled = true;
  msg.style.color = '';
  msg.textContent = '';

  const { error } = await _supabase.rpc('imposta_consenso', { p_consenso: scelta });
  sw.disabled = false;

  if (error) {
    console.error('Errore consenso:', error);
    sw.checked = !scelta;   // torna com'era
    msg.style.color = '#c0392b';
    msg.textContent = 'Non siamo riuscite a salvare la tua scelta. Riprova tra poco.';
    return;
  }
  profiloCorrente.consenso_marketing = scelta;
  msg.textContent = scelta ? 'Perfetto, sarai tra le prime a saperlo ✦' : 'Preferenza salvata ✓';
}

// ---------- Cambia password (stessa email di "Password dimenticata?") ----------
async function cambiaPassword() {
  const msg = document.getElementById('password-msg');
  const email = profiloCorrente?.email || utenteCorrente?.email;
  if (!email) return;
  msg.style.color = '';
  msg.textContent = 'Invio in corso...';

  const { error } = await _supabase.auth.resetPasswordForEmail(email, { redirectTo: URL_RESET_PASSWORD });
  if (error) {
    console.error(error);
    msg.style.color = '#c0392b';
    msg.textContent = 'Non è stato possibile inviare l\'email. Riprova tra poco.';
    return;
  }
  msg.textContent = 'Ti abbiamo inviato un\'email per scegliere la nuova password.';
}

// ---------- Esci ----------
async function esci() {
  await _supabase.auth.signOut();
  window.location.href = 'index.html';
}

// ---------- Elimina account (richiesta) ----------
let foglioApertoAlle = 0;

async function avvisoPercorsoAttivo() {
  const box = document.getElementById('avvisoPercorso');
  box.hidden = true;
  try {
    const { data } = await _supabase
      .from('percorsi')
      .select('id, percorsi_servizi(nome_servizio, quantita_totale, quantita_usata)')
      .eq('cliente_id', utenteCorrente.id)
      .eq('stato', 'attivo');
    if (!data || data.length === 0) return;
    // Presenze = pieghe ancora disponibili nel percorso
    let presenze = 0;
    data.forEach(p => (p.percorsi_servizi || []).forEach(s => {
      if (String(s.nome_servizio || '').toLowerCase().includes('piega')) {
        presenze += Math.max(0, (Number(s.quantita_totale) || 0) - (Number(s.quantita_usata) || 0));
      }
    }));
    box.textContent = presenze > 0
      ? `Hai ancora un percorso attivo con ${presenze === 1 ? '1 presenza' : presenze + ' presenze'}: eliminando l'account lo perderai.`
      : 'Hai ancora un percorso attivo: eliminando l\'account lo perderai.';
    box.hidden = false;
  } catch (e) {
    console.error('Errore controllo percorso:', e);
  }
}

function apriFoglioElimina() {
  foglioApertoAlle = Date.now();
  document.getElementById('eliminaDomanda').hidden = false;
  document.getElementById('eliminaFatto').hidden = true;
  document.getElementById('foglioElimina').hidden = false;
  avvisoPercorsoAttivo();
}

function chiudiFoglioElimina() {
  document.getElementById('foglioElimina').hidden = true;
}

function messaggioWhatsApp() {
  const p = profiloCorrente || {};
  const testo = `🗑️ *RICHIESTA DI CANCELLAZIONE ACCOUNT*\n\n` +
    `👤 ${p.nome || ''} ${p.cognome || ''}\n` +
    `📧 ${p.email || utenteCorrente?.email || ''}\n` +
    `📞 ${p.telefono || 'Non indicato'}\n\n` +
    `Chiedo la cancellazione del mio account e dei miei dati.\n\n_Inviato dall'App Enjoy_`;
  return `https://wa.me/${NUMERO_WA_SALONE}?text=${encodeURIComponent(testo)}`;
}

async function confermaElimina() {
  const btnSi = document.getElementById('btnConfermaElimina');
  const btnNo = document.getElementById('btnResto');
  btnSi.disabled = true; btnNo.disabled = true;
  btnSi.textContent = 'Invio della richiesta...';

  const { error } = await _supabase.rpc('richiedi_cancellazione');

  btnSi.disabled = false; btnNo.disabled = false;
  btnSi.textContent = 'Sì, elimina il mio account';

  if (error) {
    console.error('Errore richiesta cancellazione:', error);
    alert('Non siamo riuscite a registrare la richiesta. Riprova tra poco oppure scrivici a parrucchierienjoy@gmail.com.');
    return;
  }

  const url = messaggioWhatsApp();
  document.getElementById('linkWhatsApp').href = url;
  document.getElementById('eliminaDomanda').hidden = true;
  document.getElementById('eliminaFatto').hidden = false;
  window.open(url, '_blank');   // se il telefono lo blocca, c'è il pulsante "Apri WhatsApp"

  document.getElementById('zonaElimina').innerHTML =
    '<p class="acc-elimina-inviata">Richiesta di cancellazione inviata: cancelleremo il tuo account entro 30 giorni.</p>';
}

// ---------- Collegamenti ----------
document.addEventListener('DOMContentLoaded', () => {
  caricaDatiAccount();

  document.getElementById('btnModifica').addEventListener('click', () => {
    if (!profiloCorrente) return;
    renderModalitaModifica(profiloCorrente);
    document.getElementById('btnModifica').style.display = 'none';
    document.getElementById('btnSalva').style.display = 'inline-block';
    document.getElementById('account-msg').innerText = '';
  });

  document.getElementById('btnSalva').addEventListener('click', salvaModifiche);
  document.getElementById('swConsenso').addEventListener('change', cambiaConsenso);
  document.getElementById('btnPassword').addEventListener('click', cambiaPassword);
  document.getElementById('btnEsci').addEventListener('click', esci);

  document.getElementById('btnElimina').addEventListener('click', apriFoglioElimina);
  document.getElementById('btnResto').addEventListener('click', chiudiFoglioElimina);
  document.getElementById('btnChiudiFatto').addEventListener('click', chiudiFoglioElimina);
  document.getElementById('btnConfermaElimina').addEventListener('click', confermaElimina);

  // Sfondo: chiude solo se il tocco inizia e finisce sullo sfondo e non subito dopo l'apertura
  const sfondo = document.getElementById('foglioElimina');
  let toccoSfondo = false;
  sfondo.addEventListener('pointerdown', e => { toccoSfondo = (e.target === sfondo); });
  sfondo.addEventListener('click', e => {
    if (e.target === sfondo && toccoSfondo && Date.now() - foglioApertoAlle > 500) chiudiFoglioElimina();
    toccoSfondo = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !sfondo.hidden) chiudiFoglioElimina();
  });
});