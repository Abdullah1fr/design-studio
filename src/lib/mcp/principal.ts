import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Who is calling the MCP server. Set once per request (see authenticateMcp)
 * and read by the tools, so every tool is scoped to the caller without each
 * handler having to thread a parameter through.
 *
 *  - key user   → userId set: tools see ONLY that account's designs
 *  - owner token → userId null, owner true: the server operator (unscoped)
 */
export interface McpPrincipal {
  userId: string | null
  keyId: string | null
  owner: boolean
}

const OWNER: McpPrincipal = { userId: null, keyId: null, owner: true }
const als = new AsyncLocalStorage<McpPrincipal>()

export function runAs<T>(principal: McpPrincipal, fn: () => T): T {
  return als.run(principal, fn)
}

/** Defaults to the owner outside a request (unit tests, scripts) — the pre-keys behaviour. */
export function currentPrincipal(): McpPrincipal {
  return als.getStore() ?? OWNER
}
