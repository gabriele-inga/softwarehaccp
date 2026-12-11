/* Notifiche Web Push (F-094, corsia B): importato dal service worker generato da Workbox
 * (vite.config.ts, `workbox.importScripts`). Il messaggio arriva cifrato dal worker
 * (apps/worker/src/push) e il browser lo consegna già decifrato: { titolo, corpo, link }. */
/* global self */
'use strict';

/** Solo percorsi interni dell'app ("/…", non "//host"): un link esterno non si apre. */
function linkInterno(link) {
  return typeof link === 'string' && link.startsWith('/') && !link.startsWith('//') ? link : '/';
}

function leggi(contenuto) {
  try {
    return (contenuto && contenuto.json()) || {};
  } catch {
    return {};
  }
}

self.addEventListener('push', (evento) => {
  const dati = leggi(evento.data);
  const titolo = typeof dati.titolo === 'string' && dati.titolo ? dati.titolo : 'Registri HACCP';
  evento.waitUntil(
    self.registration.showNotification(titolo, {
      body: typeof dati.corpo === 'string' ? dati.corpo : '',
      icon: '/pwa-192x192.png',
      badge: '/pwa-64x64.png',
      lang: 'it',
      data: { link: linkInterno(dati.link) },
    }),
  );
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const link = linkInterno(evento.notification.data && evento.notification.data.link);
  const url = new URL(link, self.location.origin).href;
  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((finestre) => {
      for (const f of finestre) {
        if (new URL(f.url).origin === self.location.origin && 'focus' in f) {
          return f.focus().then((c) => (c && 'navigate' in c ? c.navigate(url) : c));
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
