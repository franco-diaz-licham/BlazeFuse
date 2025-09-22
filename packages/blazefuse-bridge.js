// BlazeFuse Bridge (page script) — registers & promotes the SW, reloads once
// Works on HTTPS and localhost
(() => {
    if (!("serviceWorker" in navigator)) return;
    if (!(location.protocol === "https:" || ["localhost", "127.0.0.1", "::1"].includes(location.hostname))) return;

    /** ----------------------------------------------------------------------------
     *  Global configuration (optional).
     *  Define window.BlazeFuse BEFORE including this file to override defaults:
     *    window.BlazeFuse = {
     *        authPaths: ["authentication","signin-oidc","signout-callback-oidc"],
     *        heartbeatMs: 300000,                  // background update checks
     *        reloadFuseKey: "reloaded-after-sw-version",
     *        enableAutoReload: true,               // false => emit events; you decide when to reload. Listen for these events in your app.
     *        debug: false                          // console logs
     *    };
     *  For back-compat you can also read/write window.BlazorSW (alias).
     *  -------------------------------------------------------------------------- */
    const config = Object.assign(
        {
            authPaths: ["authentication", "signin-oidc", "signout-callback-oidc", "login", "signin", "signout", "logout"],
            heartbeatMs: 5 * 60 * 1000,
            reloadFuseKey: "reloaded-after-sw-version",
            enableAutoReload: true,
            debug: false,
        },
        window.BlazeFuse || {}
    );

    // Back-compat alias (don’t break existing consumers)
    window.BlazeFuse = config;
    if (!window.BlazorSW) window.BlazorSW = config;

    /** Simple debug logger (no-op when config.debug=false). */
    const log = (...args) => config.debug && console.log("[BlazeFuse]", ...args);

    /** Check if current path is an authentication/OIDC route. */
    const checkAuthenticating = () => {
        const p = location.pathname.replace(/^\//, "").toLowerCase();
        return config.authPaths.some((a) => p.startsWith(String(a).toLowerCase()));
    };

    /** Emit DOM CustomEvents to allow prompt-style UIs instead of auto-reload.*/
    const emit = (type, detail) => {
        try {
            document.dispatchEvent(new CustomEvent(`blazefuse:${type}`, { detail }));
        } catch {
            /* ignore */
        }
    };

    /** Reload-once fuse (avoid loops) */
    const reloadOnce = (version = "1") => {
        if (checkAuthenticating()) return; // do not reload during OIDC redirects
        const last = sessionStorage.getItem(config.reloadFuseKey);
        if (last !== version) {
            sessionStorage.setItem(config.reloadFuseKey, version);
            log("Reloading for version", version);
            location.reload();
        }
    };

    /** Attach listeners FIRST to avoid races */
    navigator.serviceWorker.addEventListener("message", (e) => {
        if (e?.data?.type === "NEW_VERSION_READY") {
            const v = e.data.version ?? "unknown";
            emit("new-version-ready", { version: v });
            if (config.enableAutoReload) reloadOnce(v);
        }
    });

    /** Also listen for controller changes (belt & braces promotion detection).
     *  Note: DO NOT reload here to avoid double refreshes;
     *  the NEW_VERSION_READY message + fuse handles reloads reliably. */
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        emit("promoted", {});
    });

    /** Read latest build version (from Blazor assets manifest) */
    const getVersion = async () => {
        let v = Date.now().toString();
        try {
            // cache-bust the import so we truly get the latest
            await import(`/service-worker-assets.js?ts=${Date.now()}`);
            if (self.assetsManifest?.version) v = self.assetsManifest.version;
        } catch {}
        return v;
    };

    /** Unregister any SWs whose ?v differs from current */
    const cleanStaleSW = async (v) => {
        try {
            const regs = await navigator.serviceWorker.getRegistrations();
            for (const r of regs) {
                const u = new URL(r.scriptURL);
                if (u.origin === location.origin && u.pathname === "/service-worker.js" && u.searchParams.get("v") !== v) {
                    log("Unregistering stale SW", r.scope, u.search);
                    await r.unregister().catch(() => {});
                }
            }
        } catch {}
    };

    /** Register the SW for this version */
    const registerSW = async (v) => {
        const swBase = new URL("service-worker.js", location.origin).toString();
        const swUrl = swBase + (swBase.includes("?") ? "&" : "?") + "v=" + encodeURIComponent(v);
        log("Registering SW", swUrl);
        const reg = await navigator.serviceWorker.register(swUrl, { updateViaCache: "none" });
        try {
            await reg.update();
        } catch {}
        return reg;
    };

    /** Promote any waiting worker now (and for future installs) */
    const promoteSW = (reg) => {
        if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
        reg.addEventListener("updatefound", () => {
            const nw = reg.installing;
            nw &&
                nw.addEventListener("statechange", () => {
                    if (nw.state === "installed" && navigator.serviceWorker.controller) {
                        reg.waiting && reg.waiting.postMessage({ type: "SKIP_WAITING" });
                    }
                });
        });
    };

    /** Re-check for updates and promote if present */
    const kick = async (reg) => {
        try {
            await reg.update();
        } catch {}
        promoteSW(reg);
    };

    /** Only run kicks when visible */
    const onVisibility = (reg) => {
        if (document.visibilityState === "visible") kick(reg);
    };

    /** Boot sequence. */
    const boot = async () => {
        const v = await getVersion();
        await cleanStaleSW(v);
        const reg = await registerSW(v);
        promoteSW(reg);

        // pass reg through to avoid undefined in onVisibility()
        document.addEventListener("visibilitychange", () => onVisibility(reg));
        window.addEventListener("focus", () => kick(reg));
        setInterval(() => kick(reg), config.heartbeatMs);
    };

    boot().catch((e) => console.error("[BlazeFuse] registration failed", e));
})();
