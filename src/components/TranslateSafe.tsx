'use client'

// Browser auto-translate (Chrome / Edge / Safari) wraps text nodes in <font>
// tags. React still holds the ORIGINAL text node, so when it later tries to
// remove/insert relative to it, the DOM throws NotFoundError and the whole
// app falls into the "Something went wrong" screen. This is the well-known
// React-vs-translate bug (facebook/react#11538). The patch below makes those
// two DOM calls tolerant when the node was moved by the translator, so the
// page keeps working in any language.
if (typeof window !== 'undefined' && typeof Node === 'function' && Node.prototype) {
  const w = window as unknown as { __dsTranslateSafe?: boolean }
  if (!w.__dsTranslateSafe) {
    w.__dsTranslateSafe = true
    const origRemove = Node.prototype.removeChild
    Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
      if (child.parentNode !== this) {
        return child
      }
      return origRemove.call(this, child) as T
    }
    const origInsert = Node.prototype.insertBefore
    Node.prototype.insertBefore = function <T extends Node>(this: Node, newNode: T, ref: Node | null): T {
      if (ref && ref.parentNode !== this) {
        return origInsert.call(this, newNode, null) as T
      }
      return origInsert.call(this, newNode, ref) as T
    }
  }
}

export function TranslateSafe() {
  return null
}
