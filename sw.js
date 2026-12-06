// Service Worker - Enjoy Bio Hair Spa
// Installabilità PWA + gestione notifiche push

const CACHE_NAME = 'enjoy-hair-spa-v1.2.5';
const PAGINA_NOTIFICHE = './notifiche.html';

// Installazione: richiesto da Chrome per considerare il sito "installabile"
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

// Attivazione
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Gestione fetch: intercettiamo SOLO le richieste di lettura (GET).
// Le richieste che salvano dati (POST/PUT/DELETE, come le prenotazioni) passano dritte
// al browser senza passare da qui, per evitare che vengano eseguite due volte.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }
  event.respondWith(fetch(event.request));
});

// --- Notifiche push ---

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'Enjoy Bio Hair Spa', body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'Enjoy Bio Hair Spa';
  const options = {
    body: data.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    data: data.url || PAGINA_NOTIFICHE
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Tocco sulla notifica: apre la pagina Notifiche dell'app
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const urlDaAprire = new URL(event.notification.data || PAGINA_NOTIFICHE, self.registration.scope).href;

  event.waitUntil((async () => {
    const finestre = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

    // 1. La pagina Notifiche è già aperta: la portiamo in primo piano
    for (const client of finestre) {
      if (client.url.includes('notifiche.html') && 'focus' in client) {
        return client.focus();
      }
    }

    // 2. L'app è aperta su un'altra pagina: la spostiamo su Notifiche
    for (const client of finestre) {
      if ('navigate' in client && 'focus' in client) {
        try {
          await client.navigate(urlDaAprire);
          return client.focus();
        } catch (e) {
          // alcuni browser non lo permettono: proviamo ad aprire una finestra nuova
        }
      }
    }

    // 3. App chiusa (o spostamento non riuscito): apriamo la pagina Notifiche
    if (self.clients.openWindow) {
      return self.clients.openWindow(urlDaAprire);
    }
  })());
});