// True only when the focused element is a real text-entry surface.
// Sliders, checkboxes, colour pickers and buttons keep focus after you use
// them, and must NOT swallow Delete / Ctrl+Z / arrows.
const TEXT_INPUT_TYPES = new Set([
  'text', 'search', 'url', 'tel', 'email', 'password', 'number', 'date', 'datetime-local', 'month', 'time', 'week',
])

export function isTypingTarget(el: Element | null = typeof document !== 'undefined' ? document.activeElement : null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if ((el as HTMLElement).isContentEditable) return true
  if (tag === 'INPUT') return TEXT_INPUT_TYPES.has(((el as HTMLInputElement).type || 'text').toLowerCase())
  return false
}
