// ─────────────────────────────────────────────────────────────
// Interactive web-page export — ONE self-contained .html file.
//
// Every page is the exact vector render from svg-export, shown in a small
// responsive viewer (fit-to-screen, ← → / swipe-free prev/next buttons for
// multi-page designs). Elements that carry a click action work for real:
// "Play sound" plays the audio (embedded in the file when it fits), "Open
// link" opens the address in a new tab. Share it by e-mail / WhatsApp / any
// static host — it needs no server and no account.
//
// SECURITY: the file contains exactly one inline <script> that we author;
// user content only enters as (a) XML-escaped SVG from svg-export, (b) a
// JSON blob with `<` escaped, and (c) the escaped <title>. Link actions are
// re-validated (http/https/mailto/tel only) at build time AND at click time.
// ─────────────────────────────────────────────────────────────

import type { ElementAction, PageData } from '@/lib/types'
import { exportPageToSVG } from '@/lib/svg-export'
import { isRunnableAction, safeActionUrl } from '@/lib/interactions'

export interface HtmlExportResult {
  html: string
  pages: number
  /** number of clickable elements across all pages */
  actions: number
  /** sounds embedded in the file / left as links (too big or failed) */
  soundsInlined: number
  soundsLinked: number
}

const SOUND_INLINE_CAP = 6 * 1024 * 1024 // per file
const SOUND_TOTAL_CAP = 24 * 1024 * 1024 // whole page

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** JSON that is safe inside <script type="application/json"> */
export function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

/**
 * Turn every sound action's source into something that still works once the
 * file leaves the server: small files become data: URLs; the rest become
 * absolute URLs (they work while the Design Studio server is reachable).
 */
export async function resolveActionSounds(
  actions: ElementAction[],
  origin: string,
): Promise<{ actions: ElementAction[]; inlined: number; linked: number }> {
  const cache = new Map<string, string>()
  let total = 0
  let inlined = 0
  let linked = 0
  const out: ElementAction[] = []
  for (const a of actions) {
    if (a.kind !== 'sound') {
      out.push(a)
      continue
    }
    const src = a.src.trim()
    if (src.startsWith('data:')) {
      out.push(a)
      inlined++
      continue
    }
    let resolved = cache.get(src)
    if (!resolved) {
      const abs = /^https?:\/\//i.test(src) ? src : origin ? new URL(src, origin).toString() : src
      resolved = abs
      try {
        const res = await fetch(src)
        if (res.ok) {
          const buf = new Uint8Array(await res.arrayBuffer())
          if (buf.length <= SOUND_INLINE_CAP && total + buf.length <= SOUND_TOTAL_CAP) {
            const type = res.headers.get('content-type') || 'audio/mpeg'
            resolved = `data:${type};base64,${bytesToBase64(buf)}`
            total += buf.length
            inlined++
          } else linked++
        } else linked++
      } catch {
        linked++
      }
      cache.set(src, resolved)
    } else if (resolved.startsWith('data:')) inlined++
    else linked++
    out.push({ ...a, src: resolved })
  }
  return { actions: out, inlined, linked }
}

const VIEWER_CSS = `
:root{color-scheme:light dark;--bg:#f4f4f6;--fg:#1f2226;--chip:rgba(0,0,0,.08)}
@media (prefers-color-scheme:dark){:root{--bg:#121316;--fg:#f2f2f4;--chip:rgba(255,255,255,.12)}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{background:var(--bg);color:var(--fg);font:14px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;flex-direction:column}
main{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:12px}
.page{display:none;max-width:100%;max-height:100%}
.page.on{display:block}
.page svg{display:block;max-width:100%;max-height:calc(100vh - 84px);width:auto;height:auto;box-shadow:0 8px 30px rgba(0,0,0,.18);border-radius:4px}
nav{display:flex;align-items:center;justify-content:center;gap:12px;padding:10px;min-height:52px}
nav button{border:0;background:var(--chip);color:var(--fg);border-radius:999px;height:36px;min-width:36px;padding:0 14px;font-size:16px;cursor:pointer}
nav button:disabled{opacity:.35;cursor:default}
nav span{min-width:56px;text-align:center;opacity:.7;font-variant-numeric:tabular-nums}
[data-ds-action]:focus-visible{outline:3px solid #7630d7;outline-offset:2px}
`

/** The ONLY script in the file. Kept tiny and dependency-free. */
const VIEWER_JS = `
(function(){
  var data=JSON.parse(document.getElementById('ds-data').textContent);
  var pages=[].slice.call(document.querySelectorAll('.page'));
  var cur=0, audios={};
  function show(i){
    cur=Math.max(0,Math.min(pages.length-1,i));
    pages.forEach(function(p,k){p.classList.toggle('on',k===cur)});
    var c=document.getElementById('ds-count'); if(c) c.textContent=(cur+1)+' / '+pages.length;
    var pv=document.getElementById('ds-prev'), nx=document.getElementById('ds-next');
    if(pv) pv.disabled=cur===0; if(nx) nx.disabled=cur===pages.length-1;
    Object.keys(audios).forEach(function(k){try{audios[k].pause()}catch(e){}});
  }
  function okUrl(u){return /^(https?:\\/\\/|mailto:|tel:)/i.test(u)}
  function run(a){
    if(!a) return;
    if(a.kind==='link'){ if(okUrl(a.url)) window.open(a.url,'_blank','noopener,noreferrer'); return; }
    if(a.kind==='sound'){
      var el=audios[a.src]; if(!el){el=new Audio(a.src); audios[a.src]=el;}
      el.volume=typeof a.volume==='number'?Math.max(0,Math.min(1,a.volume)):1;
      try{el.currentTime=0}catch(e){}
      var p=el.play(); if(p&&p.catch) p.catch(function(){});
    }
  }
  document.addEventListener('click',function(e){
    var g=e.target&&e.target.closest?e.target.closest('[data-ds-action]'):null; if(!g) return;
    var pg=g.closest('.page'); var pi=pages.indexOf(pg); if(pi<0) return;
    run((data.actions[pi]||[])[Number(g.getAttribute('data-ds-action'))]);
  });
  document.addEventListener('keydown',function(e){
    if(e.key==='ArrowRight'||e.key==='PageDown') show(cur+1);
    else if(e.key==='ArrowLeft'||e.key==='PageUp') show(cur-1);
    else if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.getAttribute&&e.target.getAttribute('data-ds-action')!==null){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}
  });
  var pv=document.getElementById('ds-prev'), nx=document.getElementById('ds-next');
  if(pv) pv.onclick=function(){show(cur-1)}; if(nx) nx.onclick=function(){show(cur+1)};
  [].forEach.call(document.querySelectorAll('[data-ds-action]'),function(g){g.setAttribute('tabindex','0');g.setAttribute('role','button')});
  show(0);
})();
`

/** Pure builder: SVGs + resolved actions → the final HTML string. */
export function buildInteractiveHtml(opts: {
  title: string
  svgs: string[]
  /** actions[pageIndex][actionIndex] — matches the data-ds-action indexes in the SVGs */
  actions: ElementAction[][]
  lang?: string
  dir?: 'ltr' | 'rtl'
}): string {
  const cleanActions = opts.actions.map((list) =>
    list.map((a): ElementAction => {
      if (a.kind === 'link') return { kind: 'link', url: safeActionUrl(a.url) ?? '' }
      return a
    }),
  )
  const multi = opts.svgs.length > 1
  // strip the XML prolog — not allowed inside HTML
  const pagesHtml = opts.svgs
    .map((svg, i) => `<section class="page${i === 0 ? ' on' : ''}" aria-label="Page ${i + 1}">${svg.replace(/^<\?xml[^>]*\?>\s*/, '')}</section>`)
    .join('\n')
  const nav = multi
    ? `<nav aria-label="Pages"><button id="ds-prev" aria-label="Previous page">‹</button><span id="ds-count"></span><button id="ds-next" aria-label="Next page">›</button></nav>`
    : ''
  return `<!doctype html>
<html lang="${escHtml(opts.lang ?? 'en')}" dir="${opts.dir ?? 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(opts.title || 'Design')}</title>
<style>${VIEWER_CSS}</style>
</head>
<body>
<main>
${pagesHtml}
</main>
${nav}
<script type="application/json" id="ds-data">${safeJsonForScript({ actions: cleanActions })}</script>
<script>${VIEWER_JS}</script>
</body>
</html>
`
}

/** Pages → interactive HTML (async because sounds are fetched/embedded). */
export async function exportInteractiveHtml(opts: {
  pages: PageData[]
  designWidth: number
  designHeight: number
  title: string
  origin?: string
}): Promise<HtmlExportResult> {
  const perPage: ElementAction[][] = []
  const svgs = opts.pages.map((page) => {
    const actions: ElementAction[] = []
    const svg = exportPageToSVG(page, opts.designWidth, opts.designHeight, { actions })
    perPage.push(actions)
    return svg
  })
  // resolve all sounds in one pass (shared cache + size budget)
  const flat = perPage.flat()
  const resolved = await resolveActionSounds(flat, opts.origin ?? (typeof location !== 'undefined' ? location.origin : ''))
  let k = 0
  const actions = perPage.map((list) => list.map(() => resolved.actions[k++]))
  const html = buildInteractiveHtml({ title: opts.title, svgs, actions })
  return {
    html,
    pages: svgs.length,
    actions: flat.filter((a) => isRunnableAction(a)).length,
    soundsInlined: resolved.inlined,
    soundsLinked: resolved.linked,
  }
}

export function downloadHtml(html: string, filename: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
