// After `vite build`: a page for each language with its text in it, so that it can be read without running any script.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { LANGS, speaks, tagOf } from '../desktop/shared/words.js'
import { META, PATHS, SITE } from './src/meta.js'

const out = new URL('../build/site/', import.meta.url), ssr = new URL('../build/ssr/', import.meta.url)
await build({ root: fileURLToPath(new URL('.', import.meta.url)), logLevel: 'warn', publicDir: false, ssr: { noExternal: true }, build: { ssr: 'src/server.js', outDir: fileURLToPath(ssr), emptyOutDir: true } })
const { render } = await import(new URL('server.js', ssr))
rmSync(ssr, { recursive: true })

const page = readFileSync(new URL('index.html', out), 'utf8')
const escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const langs = Object.keys(PATHS)
const others = [...langs.map((l) => [l, PATHS[l]]), ['x-default', '/']]
/** Whoever comes to the front door is shown to the page in their language, before anything is painted. */
const guide = `<script>(() => {
  const LANGS = ${JSON.stringify(LANGS)}, PATHS = ${JSON.stringify(PATHS)}, speaks = ${speaks}
  let kept; try { kept = localStorage.getItem('lang') } catch {}
  const l = speaks([new URLSearchParams(location.search).get('lang'), kept, ...navigator.languages])
  if (l !== 'en') location.replace(PATHS[l] + location.hash)
})()</script>`

for (const l of langs) {
  const { title, description } = META[l], url = SITE + PATHS[l], image = `${SITE}/og/${l}.png`
  const about = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Cursor Sprite', description, url, image, inLanguage: tagOf(l),
    applicationCategory: 'DesktopEnhancementApplication', operatingSystem: 'Windows', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    downloadUrl: 'https://github.com/Jannchie/cursor-sprite/releases/latest', sameAs: 'https://github.com/Jannchie/cursor-sprite', author: { '@type': 'Person', name: 'Jannchie', url: 'https://github.com/Jannchie' },
  }
  const meta = (key, name, content) => `<meta ${key}="${name}" content="${escape(content)}">`
  const head = [
    ...(l === 'en' ? [guide] : []),
    `<title>${escape(title)}</title>`,
    meta('name', 'description', description),
    `<link rel="canonical" href="${url}">`,
    ...others.map(([to, path]) => `<link rel="alternate" hreflang="${to}" href="${SITE}${path}">`),
    meta('property', 'og:type', 'website'), meta('property', 'og:site_name', 'Cursor Sprite'), meta('property', 'og:title', title), meta('property', 'og:description', description), meta('property', 'og:url', url),
    meta('property', 'og:locale', { en: 'en_US', zh: 'zh_CN', ja: 'ja_JP', ko: 'ko_KR' }[l]),
    meta('property', 'og:image', image), meta('property', 'og:image:type', 'image/png'), meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630'), meta('property', 'og:image:alt', title),
    meta('name', 'twitter:card', 'summary_large_image'),
    `<script type="application/ld+json">${JSON.stringify(about).replace(/</g, '\\u003c')}</script>`,
  ].join('\n')
  const html = page
    .replace('<html lang="en">', `<html lang="${tagOf(l)}">`)
    .replace(/<title>[^]*?<\/title>/, () => head)
    .replace('<div id="app"></div>', `<div id="app">${await render(l)}</div>`)
  if (!html.includes('<main') || !html.includes('rel="canonical"')) throw new Error('index.html has changed; nothing was filled in')
  mkdirSync(new URL(`.${PATHS[l]}`, out), { recursive: true })
  writeFileSync(new URL(`.${PATHS[l]}index.html`, out), html)
}
writeFileSync(new URL('robots.txt', out), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`)
writeFileSync(new URL('sitemap.xml', out), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${langs.map((l) => `<url><loc>${SITE}${PATHS[l]}</loc>${others.map(([to, path]) => `<xhtml:link rel="alternate" hreflang="${to}" href="${SITE}${path}"/>`).join('')}</url>`).join('\n')}
</urlset>
`)
console.log(`pages for ${langs.join(', ')}`)
