// ElNino Service Worker — caches all exploit assets for instant re-jailbreak
// after PS5 reboot. The cache is keyed by BUILD_VERSION so it only refreshes
// when the exploit code actually changes, not on every page load.

const BUILD_VERSION = '1.0.0';
const CACHE_NAME = 'elnino-v' + BUILD_VERSION;

// All assets needed for a complete jailbreak run, relative to the page root.
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/project-logo.png',
  '/manifest.json',
  '/src/core.js',
  '/src/main.js',
  '/src/userland.js',
  '/src/firmware/supported.js',
  '/src/firmware/impl.js',
  '/src/firmware/offsets/14.00.js',
  '/src/firmware/offsets/14.10.js',
  '/src/firmware/offsets/14.20.js',
  '/src/firmware/offsets/14.22.js',
  '/src/firmware/offsets/14.23.js',
  '/src/firmware/offsets/14.40.js',
  '/src/firmware/offsets/14.42.js',
  '/src/firmware/calibration/14.00.js',
  '/src/firmware/calibration/14.10.js',
  '/src/firmware/calibration/14.20.js',
  '/src/firmware/calibration/14.22.js',
  '/src/firmware/calibration/14.23.js',
  '/src/firmware/calibration/14.40.js',
  '/src/firmware/calibration/14.42.js',
  '/src/webkit/arw.js',
  '/src/webkit/fontranges-entry.js',
  '/src/native/arena.js',
  '/src/native/boot.fast.js',
  '/src/native/boot.original.js',
  '/src/native/call.js',
  '/src/native/rop.js',
];

// Install: precache all assets so the exploit loads instantly — even
// when the hosting server is slow or the PS5 is offline (after first visit).
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // Add each asset individually; if any fail we still cache what we can.
      return Promise.allSettled(
        PRECACHE_ASSETS.map(function (url) {
          return cache.add(url).catch(function () {
            // Some assets (firmware-specific offsets) may 404 on older PS5s.
            // That's fine — the runtime picks the right one.
          });
        })
      );
    })
  );
  // Activate immediately so the new SW takes over without a page reload.
  self.skipWaiting();
});

// Activate: clean up old cache versions.
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys
          .filter(function (key) {
            return key !== CACHE_NAME;
          })
          .map(function (key) {
            return caches.delete(key);
          })
      );
    })
  );
  // Take control of all clients immediately.
  self.clients.claim();
});

// Fetch: serve from cache first, fall back to network. This makes
// re-jailbreaking nearly instant — the browser loads everything from
// local cache, avoiding the DNS → HTTPS → network round-trip.
self.addEventListener('fetch', function (event) {
  // Only handle GET requests for our own origin.
  if (event.request.method !== 'GET') return;

  var url = new URL(event.request.url);

  // Never cache elfldr endpoint or external resources.
  if (url.hostname === '127.0.0.1' && url.port === '9021') return;
  if (url.hostname === 'raw.githubusercontent.com') return;

  event.respondWith(
    caches.match(event.request).then(function (cached) {
      if (cached) {
        // Return cached response immediately.
        return cached;
      }

      // Not in cache — fetch from network and cache for next time.
      return fetch(event.request).then(function (response) {
        // Only cache successful same-origin responses.
        if (
          response.status === 200 &&
          response.type === 'basic'
        ) {
          var clone = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(event.request, clone);
          });
        }
        return response;
      });
    })
  );
});
