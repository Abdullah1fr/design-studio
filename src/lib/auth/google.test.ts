import { describe, expect, it } from 'vitest'
import { usernameFromEmail } from './google'
import { checkUsername } from './validate'

describe('usernameFromEmail', () => {
  it('always yields a valid username', () => {
    for (const e of ['Ahmed.Ali@gmail.com', 'a@b.com', '__x__@y.com', 'عبدالله@gmail.com', 'very.long.name.that.goes.on.and.on.forever@x.com', '12@x.com']) {
      const u = usernameFromEmail(e)
      expect(checkUsername(u).ok, `${e} -> ${u}`).toBe(true)
    }
  })
})
