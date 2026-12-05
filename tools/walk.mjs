// Shared recursive directory walker (ticket 08, item 5). One implementation
// for the validator's package scan and the sync script's skill-tree copy;
// the options preserve each caller's frozen traversal behavior.
import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/**
 * Collect files under dir as paths relative to base.
 * skip: entry names ignored at any type; skipDirs: directory names ignored;
 * sort: visit entries in localeCompare order; filesOnly: regular files only;
 * posix: normalize separators to '/'.
 */
export function walkFiles(dir, { base = dir, skip = new Set(), skipDirs = new Set(), sort = false, filesOnly = false, posix = false } = {}) {
  const out = []
  const visit = (current) => {
    let entries = readdirSync(current, { withFileTypes: true })
    if (sort) entries = entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (skip.has(entry.name)) continue
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name)) continue
        visit(full)
      } else if (!filesOnly || entry.isFile()) {
        const rel = relative(base, full)
        out.push(posix ? rel.split(sep).join('/') : rel)
      }
    }
  }
  visit(dir)
  return out
}
