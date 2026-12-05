// Shared test fixture helpers (ticket 08, item 6): temporary roots with
// automatic cleanup, skill-tree writing and the common SKILL.md fixture.
// Lives outside test/ so `node --test` does not execute it as a test file.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

/** Temporary directory removed when the test ends. */
export function tempRoot(t, prefix = 'dsh-mattpocock-test-') {
  const root = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return root
}

/** Write a file under root, creating parent directories. */
export function write(root, rel, content) {
  const file = join(root, rel)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

/** Write a { relativePath: content } tree under root. */
export function writeTree(root, files) {
  for (const [rel, content] of Object.entries(files)) write(root, rel, content)
}

/** Minimal SKILL.md fixture: name + English description, optional extra frontmatter lines and body. */
export function skillMd(name, { extra = '', body = `${name} body.` } = {}) {
  return `---\nname: ${name}\ndescription: ${name} English description.\n${extra}---\n${body}\n`
}
