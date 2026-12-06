/* ==========================================================
   tema-natale.js — Tema natalizio isolato
   Si accende da solo dal 6 dicembre al 7 gennaio.
   Per provarlo in altri giorni: aggiungi ?natale all'indirizzo.
   ========================================================== */
(function () {
  const forza = new URLSearchParams(window.location.search).has('natale');

  function periodoNatalizio(d) {
    const mese = d.getMonth(), giorno = d.getDate();
    return (mese === 11 && giorno >= 6) || (mese === 0 && giorno <= 7);
  }

  if (!forza && !periodoNatalizio(new Date())) return;

  function stella() {
    const s = document.createElement('span');
    s.className = 'natale-stella';
    s.textContent = '✦';
    s.setAttribute('aria-hidden', 'true');
    return s;
  }

  function stelleLogo() {
    const logo = document.querySelector('.dash-logo, .pg-logo');
    if (!logo || logo.closest('.natale-logo')) return;
    const wrap = document.createElement('span');
    wrap.className = 'natale-logo';
    logo.parentNode.insertBefore(wrap, logo);
    wrap.appendChild(stella());
    wrap.appendChild(logo);
    wrap.appendChild(stella());
  }

  function cardFeste(main) {
    if (document.getElementById('nataleCard')) return;
    const card = document.createElement('section');
    card.id = 'nataleCard';
    card.className = 'natale-card';
    card.innerHTML = `
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"
           stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4z"/>
        <path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>
      </svg>
      <h3>Buone feste</h3>
      <p>Regalati un momento per te: prenota il tuo rituale per le feste.</p>
      <a href="prenotazione.html">Prenota per le feste</a>`;
    const setup = document.getElementById('dashSetup');
    if (setup) setup.insertAdjacentElement('afterend', card);
    else main.prepend(card);
  }

  function brillantini() {
    try {
      if (!forza && sessionStorage.getItem('nataleBrillantini') === '1') return;
      sessionStorage.setItem('nataleBrillantini', '1');
    } catch (e) { }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const box = document.createElement('div');
    box.className = 'natale-brillantini';
    box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 18; i++) {
      const p = document.createElement('i');
      const d = (2 + Math.random() * 3).toFixed(1);
      p.style.width = d + 'px';
      p.style.height = d + 'px';
      p.style.left = (Math.random() * 100) + '%';
      p.style.animationDelay = (Math.random() * 2.5).toFixed(2) + 's';
      box.appendChild(p);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 7500);
  }

  function avvia() {
    document.body.classList.add('tema-natale');
    stelleLogo();
    const main = document.querySelector('.dash-main');   // solo la dashboard ha card e brillantini
    if (main) {
      cardFeste(main);
      brillantini();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia);
  else avvia();
})();