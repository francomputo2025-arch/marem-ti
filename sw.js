/* MAREM TI - PWA conectada. No almacena respuestas, sesiones ni archivos. */
self.addEventListener('install', event => { event.waitUntil(self.skipWaiting()); });
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()); });
// No se interceptan solicitudes: el navegador usa la red normalmente.
