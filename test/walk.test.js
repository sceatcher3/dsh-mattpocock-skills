/**
 * Shared directory walker unit tests (ticket 08, item 5).
 * Seam: the public export of tools/walk.mjs — walkFiles(dir, options).
 * The options preserve the two frozen traversal behaviors it replaces:
 * the validator's package scan (unsorted, POSIX paths, name skips) and the
 * sync script's copy list (sorted, native paths, files only, dir skips).
 * Expected values are hand-written literals over a fixture tree.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { walkFiles } from '../tools/walk.mjs'
import { tempRoot, write, writeTree } from '../test-helpers/fixture.mjs'

function tree(t) {
  const root = tempRoot(t, 'dsh-mattpocock-walk-')
  writeTree(root, {
    'b.txt': 'b',
    'a.txt': 'a',
    'sub/d.md': 'd',
    'sub/c.md': 'c',
    '.git/ignored.txt': 'ignored',
    'node_modules/ignored.txt': 'ignored',
    'agents/notes.md': 'notes',
    '.DS_Store': 'junk',
  })
  return root
}

test('recurses and returns relative POSIX paths, honoring the name skip set', (t) => {
  const root = tree(t)
  const files = walkFiles(root, { skip: new Set(['.git', 'node_modules']), posix: true })
  assert.deepEqual(files.sort(), ['.DS_Store', 'a.txt', 'agents/notes.md', 'b.txt', 'sub/c.md', 'sub/d.md'])
})

test('skipDirs skips directories only, never same-named files', (t) => {
  const root = tempRoot(t, 'dsh-mattpocock-walk-')
  writeTree(root, { '.git': 'gitdir: elsewhere', 'agents/notes.md': 'notes', 'keep.txt': 'keep' })
  const files = walkFiles(root, { skipDirs: new Set(['.git', 'agents']), posix: true })
  assert.deepEqual(files.sort(), ['.git', 'keep.txt'])
})

test('sort orders entries by name within each directory', (t) => {
  const root = tree(t)
  const files = walkFiles(root, { skip: new Set(['.git', 'node_modules', 'agents', '.DS_Store']), sort: true, posix: true })
  assert.deepEqual(files, ['a.txt', 'b.txt', 'sub/c.md', 'sub/d.md'])
})

test('without posix, paths use the platform separator', (t) => {
  const root = tree(t)
  const files = walkFiles(root, { skip: new Set(['.git', 'node_modules', 'agents', '.DS_Store']), filesOnly: true })
  assert.deepEqual(files.sort(), ['a.txt', 'b.txt', join('sub', 'c.md'), join('sub', 'd.md')].sort())
})

test('base rebases the returned relative paths', (t) => {
  const root = tree(t)
  const files = walkFiles(join(root, 'sub'), { base: root, posix: true })
  assert.deepEqual(files.sort(), ['sub/c.md', 'sub/d.md'])
})
