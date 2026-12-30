// Everything on the site is a file but this: /download goes straight to the installer of the latest release.
const RELEASES = 'https://github.com/Jannchie/cursor-sprite/releases/latest'

export default {
  async fetch(request) {
    if (new URL(request.url).pathname !== '/download') return new Response('Not found', { status: 404 })
    let to = RELEASES // where to look for it by hand, if its name cannot be found out
    try {
      // The file the desktop app looks for updates in; it names the installer.
      const latest = await fetch(`${RELEASES}/download/latest.yml`, { cf: { cacheTtlByStatus: { '200-299': 300, '300-599': 0 } }, signal: AbortSignal.timeout(5000) })
      const name = latest.ok && (await latest.text()).match(/^path: (cursor-sprite-setup-[\w.-]+\.exe)\s*$/m)?.[1]
      if (name) to = `${RELEASES}/download/${name}`
    } catch {}
    return new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
  },
}
