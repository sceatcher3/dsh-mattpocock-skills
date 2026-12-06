// Shared skill metadata library (ticket 02): frontmatter parsing, i18n
// Chinese-description validation and the promoted-bucket whitelist, used by
// build-manifest.mjs, validate.mjs and sync-from-checkout.mjs so these rules
// live in one place.

import { readFileSync } from 'node:fs'

export const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const KNOWN_KEYS = new Set(['name', 'description', 'disable-model-invocation', 'argument-hint', 'when-to-use', 'metadata'])

/** Promoted-bucket whitelist: the single source for build, validate and sync (ticket 08). */
export const PROMOTED_BUCKETS = Object.freeze(['engineering', 'productivity'])

/** Single-entry router (issue 01): the only skill the model may invoke directly. */
export const ROUTER_SKILL = 'ask-matt'

/** Per-entry invocation flags: only the router is model-invocable; every skill stays user-invocable. */
export function invocationFor(name) {
  return { modelInvocable: name === ROUTER_SKILL, userInvocable: true }
}

/** Manifest-level policy block, shared byte-for-byte by build-manifest and sync-from-checkout. */
export const INVOCATION_POLICY = Object.freeze({
  modelInvocable: false,
  userInvocable: true,
  note: 'Single-entry router: only ask-matt is model-invocable; every other skill is user-invocable (/name) and the router loads it on demand via read. Upstream disable-model-invocation is recorded in upstreamModelInvocable.',
})

/** Coded metadata error; each script adapts it to its own reporting dialect. */
export class SkillMetaError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'SkillMetaError'
    this.code = code
  }
}

function unquote(raw) {
  const value = raw.trim()
  if (value.startsWith('"') && value.endsWith('"')) return JSON.parse(value)
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'")
  return value
}

export function parseFrontmatter(text, file) {
  if (!text.startsWith('---\n')) throw new SkillMetaError('missing-leading-delimiter', `${file}: missing leading '---'`)
  const end = text.indexOf('\n---\n', 3)
  if (end === -1) throw new SkillMetaError('missing-closing-delimiter', `${file}: missing closing '---'`)
  const block = text.slice(4, end)
  const body = text.slice(end + 5)
  const fields = new Map()
  for (const line of block.split('\n')) {
    if (line === '' || line.startsWith('#') || line.startsWith(' ')) continue
    const match = /^([A-Za-z0-9_-]+):(.*)$/.exec(line)
    if (match === null) throw new SkillMetaError('unparseable-line', `${file}: unparseable frontmatter line ${JSON.stringify(line)}`)
    if (!KNOWN_KEYS.has(match[1])) throw new SkillMetaError('unexpected-key', `${file}: unexpected frontmatter key '${match[1]}'`)
    fields.set(match[1], unquote(match[2]))
  }
  return { fields, body }
}

export function loadDescriptions(i18nPath) {
  let parsed
  try {
    parsed = JSON.parse(readFileSync(i18nPath, 'utf8'))
  } catch (error) {
    throw new SkillMetaError('i18n-unreadable', `${i18nPath}: ${error instanceof Error ? error.message : String(error)}`)
  }
  const skills = parsed?.skills
  if (skills === null || typeof skills !== 'object' || Array.isArray(skills)) {
    throw new SkillMetaError('i18n-shape', `${i18nPath}: "skills" must be an object keyed by skill name`)
  }
  return skills
}

export function requireDescriptions(entries, descriptions, i18nPath) {
  const names = new Set(entries.map((entry) => entry.name))
  const missing = entries
    .filter((entry) => typeof descriptions[entry.name] !== 'string' || descriptions[entry.name].trim() === '')
    .map((entry) => entry.name)
  const unknown = Object.keys(descriptions).filter((name) => !names.has(name))
  if (missing.length > 0) throw new SkillMetaError('missing-zh', `${i18nPath}: missing Chinese description for: ${missing.join(', ')}`)
  if (unknown.length > 0) throw new SkillMetaError('unknown-zh', `${i18nPath}: entries for skills that do not ship: ${unknown.join(', ')}`)
  return new Map(entries.map((entry) => [entry.name, descriptions[entry.name].trim()]))
}
