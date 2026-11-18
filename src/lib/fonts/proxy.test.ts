import { describe, it, expect } from 'vitest'
import { buildUpstreamCssUrl, isSafeGstaticPath, rewriteFontCss, upstreamFamilyParam } from './proxy'

describe('first-party font relay (pure rules)', () => {
  it('accepts catalog families with a weight axis, rejects everything else', () => {
    expect(upstreamFamilyParam('Cairo:wght@400;700')).toBe('family=Cairo:wght@400;700')
    expect(upstreamFamilyParam('Abril Fatface')).toBe('family=Abril+Fatface')
    expect(upstreamFamilyParam('Not A Real Font')).toBeNull()
    expect(upstreamFamilyParam('Cairo:wght@400;700;evil')).toBeNull()
    expect(upstreamFamilyParam('Cairo:ital,wght@0,400')).toBeNull()
  })
  it('builds one upstream URL, refuses empty / oversize / any bad member', () => {
    expect(buildUpstreamCssUrl(['Inter:wght@400', 'Cairo:wght@400;700'])).toBe('https://fonts.googleapis.com/css2?family=Inter:wght@400&family=Cairo:wght@400;700&display=swap')
    expect(buildUpstreamCssUrl([])).toBeNull()
    expect(buildUpstreamCssUrl(['Inter', 'evil.com/x'])).toBeNull()
    expect(buildUpstreamCssUrl(Array.from({ length: 200 }, () => 'Inter'))).toBeNull()
  })
  it('rewrites gstatic URLs and only relays plain font paths', () => {
    const out = rewriteFontCss("src: url(https://fonts.gstatic.com/s/cairo/v28/abc.woff2) format('woff2');")
    expect(out).not.toContain('gstatic.com')
    expect(out).toContain('/api/fonts/file?p=%2Fs%2Fcairo%2Fv28%2Fabc.woff2')
    expect(isSafeGstaticPath('/s/cairo/v28/abc.woff2')).toBe(true)
    for (const bad of [null, '', 's/x', '/../etc/passwd', '//evil.com/x', '/s/a b', '/s\\x']) expect(isSafeGstaticPath(bad as string | null)).toBe(false)
  })
})
