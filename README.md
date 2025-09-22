<h1>BlazeFuse</h1>

<p><strong>BlazeFuse</strong> is a tiny Service Worker + page bridge that gives <strong>instant, safe updates</strong> to Blazor WebAssembly apps—no more users stuck on stale caches.</p>
<p><em>Built to solve recurring Blazor caching/stale-build issues in production. I am sharing it in case it helps others.</em></p>

<blockquote>Works on HTTPS and <code>localhost</code>. Requires the Blazor-generated <code>service-worker-assets.js</code> from <code>dotnet publish</code>.</blockquote>

<hr />

<h2>🚀 Features</h2>
<ul>
  <li><strong>Instant updates:</strong> registers <code>/service-worker.js?v=&lt;version&gt;</code> so the browser always fetches the latest worker.</li>
  <li><strong>No stale caches:</strong> pre-caches on install, deletes old caches on activate.</li>
  <li><strong>Zero-downtime swap:</strong> promotes new workers via <code>skipWaiting</code> + a one-time reload fuse.</li>
  <li><strong>SPA routing:</strong> serves <code>index.html</code> from cache for navigations (auth routes excluded).</li>
  <li><strong>Configurable:</strong> simple options for auth paths, heartbeat interval, auto-reload.</li>
</ul>

<hr />

<h2>🏁 Quick Start</h2>
<ol>
  <li><strong>Service Worker:</strong> copy <code>service-worker.js</code> to <code>wwwroot/</code> (it imports <code>service-worker-assets.js</code>).</li>
  <li><strong>Bridge:</strong> copy <code>blazefuse-bridge.js</code> to <code>wwwroot/scripts/</code>.</li>
  <li>Reference in <code>wwwroot/index.html</code> (near the end of <code>&lt;body&gt;</code>):</li>
</ol>

<pre><code>&lt;!-- Blazor --&gt;
&lt;script src="_framework/blazor.webassembly.js"&gt;&lt;/script&gt;

&lt;!-- Optional configuration --&gt;
&lt;script&gt;
  window.BlazeFuse = {
    authPaths: ["authentication","signin-oidc","signout-callback-oidc"],
    heartbeatMs: 300000,
    enableAutoReload: true,
    reloadFuseKey: "reloaded-after-sw-version"
  };
  // Back-compat alias (optional):
  window.BlazorSW = window.BlazeFuse;
&lt;/script&gt;

&lt;!-- Register &amp; promote the Service Worker --&gt;
&lt;script src="scripts/blazefuse-bridge.js"&gt;&lt;/script&gt;</code></pre>

<p>Publish &amp; deploy:</p>
<pre><code>dotnet publish -c Release</code></pre>

<hr />

<h2>🔔 Optional Events</h2>
<p>If <code>enableAutoReload: false</code>, listen for:</p>
<pre><code>document.addEventListener("blazefuse:new-version-ready", e =&gt; {
  // show “New version available” toast
});
document.addEventListener("blazefuse:promoted", e =&gt; {
  // reload or defer
  location.reload();
});</code></pre>

<hr />

<h2>🗄️ Server Caching Hints</h2>
<ul>
  <li>Do <strong>not</strong> cache: <code>index.html</code>, <code>service-worker.js</code>, <code>service-worker-assets.js</code>.</li>
  <li>Long-cache hashed assets (<code>*.js</code>, <code>*.css</code>, <code>*.wasm</code>, images) with <code>immutable</code>.</li>
</ul>

<hr />

<h2>📜 License</h2>
<p>MIT</p>
