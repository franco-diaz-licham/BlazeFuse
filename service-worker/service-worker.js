// Import service worker file
try {
    self.importScripts("./service-worker-assets.js");
} catch (e) {
    console.warn("[SW] assets manifest load failed", e);
    self.assetsManifest = { assets: [], version: String(Date.now()) };
}

/** Caching suffix. */
const cacheNamePrefix = "offline-cache-";

/** Caching suffix with build version stampt to identify between versions of caches. */
const cacheName = `${cacheNamePrefix}${self.assetsManifest.version}`;

/** Common authentication paths.*/
const authPaths = ["authentication", "signin-oidc", "signout-callback-oidc", "login", "signin", "signout", "logout"];

/** Include caching of these files. */
const offlineAssetsInclude = [/\.dll$/, /\.pdb$/, /\.wasm$/, /\.html$/, /\.js$/, /\.json$/, /\.css$/, /\.woff$/, /\.png$/, /\.jpe?g$/, /\.gif$/, /\.ico$/, /\.blat$/, /\.dat$/, /\.jpg$/];

/** Exclude caching any of these assets. */
const offlineAssetsExclude = [/^service-worker\.js$/, /^service-worker-assets\.js$/, /^manifest\.json$/, /\.pdb$/, /^_content\/MudBlazor\//];

// Load events
self.addEventListener("install", (event) => event.waitUntil(handleOnInstall(event)));
self.addEventListener("activate", (event) => event.waitUntil(handleOnActivate(event)));
self.addEventListener("fetch", (event) => event.respondWith(handleOnFetch(event)));
self.addEventListener("message", (event) => handleOnMessage(event));

/** Pre-cache app resources (HTML/CSS/JS/wasm). */
async function handleOnInstall(event) {
    // Get all assets to be cached
    const assetsRequests = (self.assetsManifest.assets || [])
        .filter((asset) => offlineAssetsInclude.some((pattern) => pattern.test(asset.url)))
        .filter((asset) => !offlineAssetsExclude.some((pattern) => pattern.test(asset.url)))
        .map((asset) => new Request(asset.url, { integrity: asset.hash, cache: "no-cache" }));

    // Cache all chosen files (best-effort; if an entry fails integrity it will be skipped).
    const cache = await caches.open(cacheName);
    try {
        await cache.addAll(assetsRequests);
    } catch {
        /* ignore */
    }
}

/** Clean up old caches and force new worker to start controlling tabs and broadcast that new version is ready. */
async function handleOnActivate(event) {
    // Delete old cache and take control.
    await onActivate(event);
    await self.clients.claim();

    // Tell all open tabs a new version is ready
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) client.postMessage({ type: "NEW_VERSION_READY", version: self.assetsManifest.version });
}

/** Only intercept GET; never intercept the SW/manifest files (get always from server). */
async function handleOnFetch(event) {
    if (event.request.method !== "GET") return fetch(event.request);
    const url = new URL(event.request.url);
    if (url.pathname.endsWith("/service-worker.js") || url.pathname.endsWith("/service-worker-assets.js")) return fetch(event.request);
    return onFetch(event);
}

/** Recieve commands and execute skipWaiting for new service worker to be installed. */
async function handleOnMessage(event) {
    if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
}

/** Clear old cache. */
async function onActivate(event) {
    const cacheKeys = await caches.keys();
    await Promise.all(cacheKeys.filter((key) => key.startsWith(cacheNamePrefix) && key !== cacheName).map((key) => caches.delete(key)));
}

/** Fetch requests that is not app routing or authentication paths. Important for non-cache files defined in web.config file. */
async function onFetch(event) {
    let cachedResponse = null;
    const url = new URL(event.request.url);
    const basePath = new URL(self.registration.scope).pathname.replace(/\/$/, "");

    // Check if get is app routing or common authentication urls
    const isNavigate = event.request.mode === "navigate";
    const isAuthRoute = authPaths.some((route) => url.pathname.startsWith(`${basePath}/${route}`));
    const shouldServeIndexHtml = isNavigate && !isAuthRoute;

    // Get file from cache or from server (index.html is the main interest)
    const request = shouldServeIndexHtml ? "index.html" : event.request;
    const cache = await caches.open(cacheName);
    cachedResponse = await cache.match(request);
    return cachedResponse || fetch(event.request);
}
