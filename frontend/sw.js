// ==============================================================================
// sw.js - Service Worker de EnvioBot Full
// Gestiona notificaciones nativas de escritorio y eventos en segundo plano
// ==============================================================================

const CACHE_NAME = 'enviobot-full-v106';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './movil.html',
  './css/movil.css',
  './js/movil.js',
  './css/style.css',
  './js/app.js',
  './js/theme.js',
  './js/teclado-formularios.js',
  './js/notifications.js',
  './img/icon.png',
  './img/icon_192.png',
  './img/icon_512.png',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Manejo de peticiones de red (requerido por Chromium para instalación automática de PWA)
self.addEventListener('fetch', (event) => {
  // 'no-cache' obliga a revalidar con el servidor: sin esto el navegador del teléfono puede reusar un movil.js o index.html viejo
  // (el servidor no manda Cache-Control) y mostrar números de una versión anterior.
  let pedido = event.request;
  try { if (pedido.method === 'GET') pedido = new Request(event.request, { cache: 'no-cache' }); } catch (e) { pedido = event.request; }
  event.respondWith(
    fetch(pedido).catch(() => caches.match(event.request))
  );
});

// Manejo de clic en la notificación del sistema
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  // Enfocar ventana abierta o abrir una nueva si está cerrada
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (let client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('./#colecta');
      }
    })
  );
});

// Manejo de eventos Push remotos (Web Push API)
self.addEventListener('push', (event) => {
  let data = {
    title: 'EnvioBot Full — Alerta de Stock',
    body: 'Tenés publicaciones en fecha límite de reposición.',
    icon: 'img/icon_512.png',
    badge: 'img/icon.png'
  };

  if (event.data) {
    try {
      data = Object.assign(data, event.data.json());
    } catch (e) {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || '/img/enviobot_app_icon.png',
    badge: data.badge || '/img/enviobot_app_icon.png',
    vibrate: [200, 100, 200],
    data: data.data || { url: '/' },
    tag: 'enviobot-alert',
    renotify: true
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});
