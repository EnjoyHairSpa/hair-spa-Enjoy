// occhio-password.js
// Aggiunge a TUTTI i campi password della pagina un "occhio" per mostrare/nascondere la password.
// File isolato: basta caricarlo nella pagina (es. index.html, reset-password.html), non tocca altro codice.

(function () {
    const OCCHIO_APERTO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    const OCCHIO_CHIUSO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

    function aggiungiOcchio(input) {
        if (input.dataset.occhio) return;
        input.dataset.occhio = '1';

        // Il campo va dentro un contenitore: i margini passano al contenitore, così l'occhio resta centrato
        const cs = getComputedStyle(input);
        const box = document.createElement('span');
        box.style.cssText = 'position:relative; display:block; width:100%;';
        box.style.marginTop = cs.marginTop;
        box.style.marginBottom = cs.marginBottom;
        input.parentNode.insertBefore(box, input);
        box.appendChild(input);
        input.style.marginTop = '0';
        input.style.marginBottom = '0';
        input.style.paddingRight = '46px';
        input.style.boxSizing = 'border-box';
        input.style.width = '100%';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Mostra la password');
        btn.innerHTML = OCCHIO_APERTO;
        btn.style.cssText = 'position:absolute; right:6px; top:50%; transform:translateY(-50%);' +
            'background:none !important; border:0 !important; box-shadow:none !important; padding:8px;' +
            'margin:0; width:auto; min-width:0; color:var(--gold, #c5a059); cursor:pointer; line-height:0;';

        btn.addEventListener('click', () => {
            const mostra = input.type === 'password';
            input.type = mostra ? 'text' : 'password';
            btn.innerHTML = mostra ? OCCHIO_CHIUSO : OCCHIO_APERTO;
            btn.setAttribute('aria-label', mostra ? 'Nascondi la password' : 'Mostra la password');
        });

        box.appendChild(btn);
    }

    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('input[type="password"]').forEach(aggiungiOcchio);
    });
})();