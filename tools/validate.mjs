// In-repo release validator (ticket 04). Runs the checks RELEASING step 2
// needs before packing, so a fresh clone can verify itself without any
// file outside the repository. Usage: node tools/validate.mjs [package-root]
// Checks: package.json files/exports exist; skills/index.json matches the
// skill folders and i18n/zh.json; SKILL.md frontmatter parses; relative
// links in skill bodies resolve; shell helpers are 100755 in the git index.
// Frontmatter and i18n rules come from the shared skill-meta library.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { SkillMetaError, parseFrontmatter, loadDescriptions, requireDescriptions, PROMOTED_BUCKETS } from './skill-meta.mjs'
import { renderRouter } from './build-router.mjs'
import { walkFiles } from './walk.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = process.argv[2] ?? join(here, '..')
const errors = []
// Collects problems for the end-of-run report; never exits early.
const collectError = (message) => errors.push(message)

/** Segment-wise glob match: * within one segment, ** across any depth. */
function matchSegments(pattern, parts) {
  if (pattern.length === 0) return parts.length === 0
  const [head, ...rest] = pattern
  if (head === '**') {
    for (let skip = 0; skip <= parts.length; skip++) {
      if (matchSegments(rest, parts.slice(skip))) return true
    }
    return false
  }
  if (parts.length === 0) return false
  return segmentMatches(head, parts[0]) && matchSegments(rest, parts.slice(1))
}

function segmentMatches(pattern, name) {
  const pieces = pattern.split('*')
  if (pieces.length === 1) return pattern === name
  if (!name.startsWith(pieces[0])) return false
  if (!name.endsWith(pieces[pieces.length - 1])) return false
  let index = pieces[0].length
  for (let i = 1; i < pieces.length - 1; i++) {
    const found = name.indexOf(pieces[i], index)
    if (found === -1) return false
    index = found + pieces[i].length
  }
  return name.length - pieces[pieces.length - 1].length >= index
}

function checkPackageFiles() {
  let pkg
  try {
    pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  } catch (error) {
    collectError(`package.json: ${error.message}`)
    return
  }
  const files = walkFiles(root, { skip: new Set(['.git', 'node_modules', '.scratch']), posix: true })
  const matches = (pattern) => files.some((file) => matchSegments(pattern.split('/'), file.split('/')))
  for (const declared of pkg.files ?? []) {
    if (declared.includes('*')) {
      if (!matches(declared)) collectError(`package.json files: pattern '${declared}' matches no file`)
    } else if (!existsSync(join(root, declared))) {
      collectError(`package.json files: declared file '${declared}' is missing`)
    }
  }
  for (const [key, target] of Object.entries(pkg.exports ?? {})) {
    if (typeof target !== 'string') continue
    const clean = target.startsWith('./') ? target.slice(2) : target
    if (clean.includes('*')) {
      if (!matches(clean)) collectError(`package.json exports['${key}']: target '${target}' matches no file`)
    } else if (!existsSync(join(root, clean))) {
      collectError(`package.json exports['${key}']: target '${target}' is missing`)
    }
  }
}

const BUCKETS = PROMOTED_BUCKETS

function collectDiskSkills() {
  const skills = []
  for (const bucket of BUCKETS) {
    const bucketDir = join(root, 'skills', bucket)
    if (!existsSync(bucketDir)) continue
    for (const name of readdirSync(bucketDir).sort()) {
      const skillFile = join(bucketDir, name, 'SKILL.md')
      if (!existsSync(skillFile)) continue
      const rel = `skills/${bucket}/${name}/SKILL.md`
      let parsed
      try {
        const text = readFileSync(skillFile, 'utf8')
        parsed = parseFrontmatter(text, rel)
        parsed.text = text
      } catch (error) {
        collectError(error instanceof SkillMetaError ? error.message : `${rel}: ${error.message}`)
        continue
      }
      const fields = parsed.fields
      if (fields.get('name') !== name) {
        collectError(`${rel}: name '${fields.get('name')}' differs from folder '${name}'`)
        continue
      }
      if (!fields.get('description')) {
        collectError(`${rel}: missing description`)
        continue
      }
      skills.push({ name, bucket, dir: `${bucket}/${name}`, fields, body: parsed.body, text: parsed.text, rel, skillDir: join(bucketDir, name) })
    }
  }
  return skills
}

function checkManifest(skills, descriptions) {
  let manifest
  try {
    manifest = JSON.parse(readFileSync(join(root, 'skills', 'index.json'), 'utf8'))
  } catch (error) {
    collectError(`skills/index.json: ${error.message}`)
    return
  }
  if (!Array.isArray(manifest.skills)) {
    collectError('skills/index.json: "skills" must be an array')
    return
  }
  const byName = new Map(manifest.skills.map((entry) => [entry.name, entry]))
  for (const skill of skills) {
    if (!byName.has(skill.name)) collectError(`skills/index.json: no manifest entry for disk skill '${skill.name}' (${skill.dir})`)
  }
  for (const entry of manifest.skills) {
    const skill = skills.find((candidate) => candidate.name === entry.name)
    if (!skill) {
      collectError(`skills/index.json: entry '${entry.name}' has no skill folder on disk`)
      continue
    }
    if (entry.dir !== skill.dir) collectError(`skills/index.json: entry '${entry.name}' dir '${entry.dir}' does not match disk '${skill.dir}'`)
    if (entry.description !== skill.fields.get('description')) collectError(`skills/index.json: entry '${skill.name}' description differs from SKILL.md frontmatter (run npm run manifest)`)
    if (descriptions) {
      const expectedZh = typeof descriptions[skill.name] === 'string' ? descriptions[skill.name].trim() : undefined
      if (entry.descriptionZh !== expectedZh) collectError(`skills/index.json: entry '${skill.name}' descriptionZh differs from i18n/zh.json (run npm run manifest)`)
    }
  }
  if (manifest.count !== skills.length) collectError(`skills/index.json: count ${manifest.count} does not match ${skills.length} skills on disk`)
}

function checkI18n(skills) {
  const i18nRel = 'i18n/zh.json'
  let descriptions
  try {
    descriptions = loadDescriptions(join(root, 'i18n', 'zh.json'))
  } catch (error) {
    collectError(error instanceof SkillMetaError ? error.message : `${i18nRel}: ${error.message}`)
    return undefined
  }
  try {
    requireDescriptions(skills, descriptions, i18nRel)
  } catch (error) {
    collectError(error instanceof SkillMetaError ? error.message : `${i18nRel}: ${error.message}`)
  }
  return descriptions
}

/** Relative markdown links in skill bodies must resolve; fenced code, anchors and external URLs are skipped.
 * Intentionally different from sync-from-checkout.mjs's checkLinks (review ruling, ticket 08):
 * the validator skips fenced code and treats broken targets as errors; sync does not skip
 * fences and additionally warns on links to other SKILL.md files. Both rules are deliberate. */
function checkLinks(skills) {
  for (const skill of skills) {
    const prefixLen = skill.text.length - skill.body.length
    const bodyStartLine = skill.text.slice(0, prefixLen).split('\n').length - 1
    let inFence = false
    const lines = skill.body.split('\n')
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence
        continue
      }
      if (inFence) continue
      for (const match of line.matchAll(/\[[^\]]*\]\(([^)]*)\)/g)) {
        let target = match[1].trim()
        if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1)
        else target = target.split(/\s+/)[0]
        if (target === '' || target.startsWith('#')) continue
        if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue
        let decoded = target
        try { decoded = decodeURIComponent(target) } catch { /* keep the raw target */ }
        const resolved = join(skill.skillDir, decoded)
        if (!existsSync(resolved)) {
          collectError(`${skill.rel}:${bodyStartLine + i + 1}: broken relative link '${target}' (${relative(root, resolved).split(sep).join('/')} does not exist)`)
        }
      }
    }
  }
}

/** Executable bits come from the git index (100755), never the working tree: FUSE mounts misreport them. */
function checkExecBits() {
  const result = spawnSync('git', ['-C', root, 'ls-files', '-s'], { encoding: 'utf8' })
  if (result.error || result.status !== 0) {
    collectError(`git ls-files -s failed in ${root}: ${result.error?.message ?? ((result.stderr ?? '').trim() || 'unknown error')}`)
    return
  }
  const modes = new Map()
  for (const line of result.stdout.split('\n')) {
    const match = /^(\d{6}) [0-9a-f]{40,64} \d\t(.+)$/.exec(line)
    if (match) modes.set(match[2], match[1])
  }
  for (const [path, mode] of modes) {
    if (path.endsWith('.sh') && mode !== '100755') {
      collectError(`${path}: git index mode ${mode}, expected 100755 (fix: git update-index --chmod=+x ${path})`)
    }
  }
  for (const file of walkFiles(root, { skip: new Set(['.git', 'node_modules', '.scratch']), posix: true })) {
    if (file.endsWith('.sh') && !modes.has(file)) collectError(`${file}: shell helper is not tracked in the git index`)
  }
}

/** Preview SVGs must be browser-renderable. WPF geometry exports prefix path
 * data with a fill-rule marker (F0/F1); SVG treats that as an invalid command
 * and silently drops the whole path, so reject any non-SVG character in d. */
function checkPreviewSvgs() {
  const docsDir = join(root, 'docs')
  if (!existsSync(docsDir)) return
  for (const name of readdirSync(docsDir)) {
    if (!/^preview.*\.svg$/.test(name)) continue
    const rel = `docs/${name}`
    const text = readFileSync(join(docsDir, name), 'utf8')
    if (!/width="640" height="300" viewBox="0 0 640 300"/.test(text)) {
      collectError(`${rel}: expected width="640" height="300" viewBox="0 0 640 300"`)
    }
    for (const match of text.matchAll(/\sd="([^"]*)"/g)) {
      const data = match[1]
      if (!/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$/.test(data)) {
        collectError(`${rel}: path data contains non-SVG characters (WPF F0/F1 fill-rule prefix?): ${data.slice(0, 24)}...`)
      }
    }
  }
}

/** The generated compact router must match its inputs byte-for-byte. */
function checkRouter() {
  const routerPath = join(root, 'router', 'index.md')
  const hintsPath = join(root, 'tools', 'router-hints.json')
  const flowsPath = join(root, 'tools', 'router-flows.json')
  if (!existsSync(routerPath) || !existsSync(hintsPath) || !existsSync(flowsPath)) {
    collectError('router: generated router inputs are missing (run npm run router)')
    return
  }
  let rendered
  try {
    const manifest = JSON.parse(readFileSync(join(root, 'skills', 'index.json'), 'utf8'))
    const routerBody = readFileSync(join(root, 'skills', 'engineering', 'ask-matt', 'SKILL.md'), 'utf8')
    const hints = JSON.parse(readFileSync(hintsPath, 'utf8'))
    const flows = JSON.parse(readFileSync(flowsPath, 'utf8'))
    rendered = renderRouter({ manifest, routerBody, hints, flows, root })
  } catch (error) {
    collectError(`router: ${error instanceof Error ? error.message : String(error)}`)
    return
  }
  if (readFileSync(routerPath, 'utf8') !== rendered.index) {
    collectError('router/index.md is stale (run npm run router)')
  }
  const sectionsDir = join(root, 'router', 'sections')
  if (!existsSync(sectionsDir)) {
    collectError('router/sections is missing (run npm run router)')
    return
  }
  const expected = new Set(rendered.sections.map((section) => section.slug + '.md'))
  for (const section of rendered.sections) {
    const file = join(sectionsDir, section.slug + '.md')
    if (!existsSync(file)) {
      collectError(`router/sections/${section.slug}.md is missing`)
    } else if (readFileSync(file, 'utf8') !== section.content) {
      collectError(`router/sections/${section.slug}.md is stale (run npm run router)`)
    }
  }
  for (const file of readdirSync(sectionsDir)) {
    if (file.endsWith('.md') && !expected.has(file)) {
      collectError(`router/sections/${file} is not generated (run npm run router)`)
    }
  }
}

checkPackageFiles()
const skills = collectDiskSkills()
const descriptions = checkI18n(skills)
checkManifest(skills, descriptions)
checkLinks(skills)
checkRouter()
checkExecBits()
checkPreviewSvgs()

if (errors.length > 0) {
  for (const message of errors) console.error(`validate: ${message}`)
  console.error(`validate: ${errors.length} problem(s) found`)
  process.exitCode = 1
} else {
  console.log(`validate: OK (${skills.length} skills)`)
}
