// Regenerate skills/index.json from the skill folders shipped in this package.
// Use after adding, removing, or renaming a skill folder, or after editing a
// SKILL.md frontmatter. Network sync of upstream content is a separate step.
// Usage: node tools/build-manifest.mjs [package-root]
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  NAME_RE,
  PROMOTED_BUCKETS,
  SkillMetaError,
  parseFrontmatter as parseSharedFrontmatter,
  loadDescriptions as loadSharedDescriptions,
  requireDescriptions as requireSharedDescriptions,
} from './skill-meta.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = process.argv[2] ?? join(here, '..')
const skillsRoot = join(root, 'skills')
const manifestPath = join(skillsRoot, 'index.json')
const i18nPath = join(root, 'i18n', 'zh.json')

const BUCKETS = PROMOTED_BUCKETS

// The shared library throws coded SkillMetaErrors; this script's frozen dialect
// is a plain Error carrying the library message, so adapt only those.
function meta(fn) {
  try {
    return fn()
  } catch (error) {
    if (error instanceof SkillMetaError) throw new Error(error.message)
    throw error
  }
}

function parseFrontmatter(file) {
  return meta(() => parseSharedFrontmatter(readFileSync(file, 'utf8'), file)).fields
}

function collect() {
  const entries = []
  for (const bucket of BUCKETS) {
    const bucketDir = join(skillsRoot, bucket)
    if (!existsSync(bucketDir)) continue
    for (const name of readdirSync(bucketDir).sort()) {
      const skillFile = join(bucketDir, name, 'SKILL.md')
      if (!existsSync(skillFile)) continue
      const fields = parseFrontmatter(skillFile)
      if (!NAME_RE.test(name)) throw new Error(`${skillFile}: folder name is not a valid skill name`)
      if (fields.get('name') !== name) throw new Error(`${skillFile}: name '${fields.get('name')}' differs from folder '${name}'`)
      const description = fields.get('description')
      if (!description) throw new Error(`${skillFile}: missing description`)
     const argumentHint = fields.get('argument-hint')
      const whenToUse = fields.get('when-to-use')
      if (whenToUse !== undefined && whenToUse.trim() === '') throw new Error(`${skillFile}: empty when-to-use`)
     entries.push({
        name,
        bucket,
        dir: `${bucket}/${name}`,
        description,
        invocation: { modelInvocable: true, userInvocable: true },
        upstreamModelInvocable: fields.get('disable-model-invocation') !== 'true',
       ...(argumentHint ? { argumentHint } : {}),
        ...(whenToUse ? { whenToUse } : {}),
     })
    }
  }
  return entries
}

function loadDescriptions() {
  return meta(() => loadSharedDescriptions(i18nPath))
}

function requireDescriptions(entries, descriptions) {
  return meta(() => requireSharedDescriptions(entries, descriptions, i18nPath))
}

const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : undefined
const collected = collect()
if (collected.length === 0) throw new Error('no skills found')

// Keep the established order, append new skills at the end.
const previousOrder = new Map((previous?.skills ?? []).map((entry, index) => [entry.name, index]))
collected.sort((left, right) => {
  const a = previousOrder.get(left.name) ?? Number.MAX_SAFE_INTEGER
  const b = previousOrder.get(right.name) ?? Number.MAX_SAFE_INTEGER
  return a - b || left.name.localeCompare(right.name)
})

const descriptions = requireDescriptions(collected, loadDescriptions())
const skills = collected.map((entry) => ({
  name: entry.name,
  bucket: entry.bucket,
  dir: entry.dir,
  description: entry.description,
  descriptionZh: descriptions.get(entry.name),
  invocation: entry.invocation,
  upstreamModelInvocable: entry.upstreamModelInvocable,
 ...(entry.argumentHint ? { argumentHint: entry.argumentHint } : {}),
  ...(entry.whenToUse ? { whenToUse: entry.whenToUse } : {}),
}))

// NOTICE.md records the upstream sync point (repo, commit, date, version,
// license). When no previous manifest survives, recover the metadata from
// it instead of silently dropping to the bare repo/license default.
function upstreamFromNotice(root) {
  const noticePath = join(root, 'NOTICE.md')
  if (!existsSync(noticePath)) return undefined
  const text = readFileSync(noticePath, 'utf8')
  const pick = (re) => { const m = re.exec(text); return m ? m[1].trim() : undefined }
  const repo = pick(/^- Repository: (.+)$/m)
  const commit = pick(/^- Commit: ([0-9a-f]{7,40}) \(/m)
  const syncedAt = pick(/^- Commit: [0-9a-f]{7,40} \((\d{4}-\d{2}-\d{2})\)$/m)
  const version = pick(/^- Upstream plugin version: (.+)$/m)
  const license = pick(/^- License: (.+)$/m)
  if (repo === undefined && commit === undefined) return undefined
  return {
    ...(repo !== undefined ? { repo } : {}),
    ...(version !== undefined ? { version } : {}),
    ...(license !== undefined ? { license } : {}),
    ...(commit !== undefined ? { syncedFromCommit: commit } : {}),
    ...(syncedAt !== undefined ? { syncedAt } : {}),
  }
}

const manifest = {
 name: JSON.parse(readFileSync(join(root ?? here, 'package.json'), 'utf8')).name,
  upstream: previous?.upstream ?? upstreamFromNotice(root) ?? {
   repo: 'https://github.com/mattpocock/skills',
   license: 'MIT',
 },
  invocationPolicy: {
    modelInvocable: true,
    userInvocable: true,
    note: 'All shipped skills are both model- and user-invocable; upstream disable-model-invocation is recorded in upstreamModelInvocable.',
  },
  count: skills.length,
  skills,
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`wrote ${manifestPath}: ${manifest.count} skills`)
