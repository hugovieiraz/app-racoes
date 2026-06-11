/* Faz o app abrir mesmo sem internet, guardando os arquivos no aparelho. */
const CACHE = "racoes-v1";
const ARQUIVOS = [
  "./", "./index.html", "./app.js", "./firebase-config.js",
  "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  // Não interceptar chamadas do Firebase (precisam ir à rede)
  if (req.url.includes("googleapis.com") || req.url.includes("gstatic.com") || req.url.includes("firebaseio.com")) return;
  e.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(resp => {
      const copia = resp.clone();
      caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
      return resp;
    }).catch(() => cached))
  );
});
