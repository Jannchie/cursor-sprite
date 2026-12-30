// Everything on the site is a file but this: /download goes straight to the installer of the latest release.
const RELEASES = 'https://github.com/Jannchie/cursor-sprite/releases'
const redirect = (to, keep) => new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': keep, 'X-Robots-Tag': 'noindex' } })

export default {
  async fetch(request, env, ctx) {
    const { origin, pathname } = new URL(request.url)
    if (pathname !== '/download') return new Response('Not found', { status: 404 })
    const known = await caches.default.match(`${origin}/download`)
    if (known) return known
    try {
      // The file the desktop app looks for updates in; it names the installer.
      const latest = await fetch(`${RELEASES}/latest/download/latest.yml`, { signal: AbortSignal.timeout(3000) })
      const [, version, name] = (latest.ok && (await latest.text()).match(/^version: ([\d.]+)$[^]*^path: (cursor-sprite-setup-[\w.-]+\.exe)\s*$/m)) || []
      if (name) {
        // By its version, not as the latest: that one is gone from there with the next release, while this may still be kept.
        const found = redirect(`${RELEASES}/download/v${version}/${name}`, 'max-age=0, s-maxage=300')
        ctx.waitUntil(caches.default.put(`${origin}/download`, found.clone()))
        return found
      }
    } catch {}
    return redirect(`${RELEASES}/latest`, 'no-store') // to look for it by hand
  },
}
