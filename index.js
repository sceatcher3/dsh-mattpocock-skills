/**
 * dsh-mattpocock-skills: Matt Pocock's agent skills for DeepSeek Harness.
 *
 * Registers the bundled skills as one skill provider ("mattpocock-skills") at
 * bundled precedence (rank 600), so a project or user skill with the same name
 * still wins. Bodies are read lazily from skills/index.json on demand.
 */
import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const defaultSkillsRoot = join(here, 'skills')
const defaultRouterIndex = join(here, 'router', 'index.md')

const PROVIDER_NAME = 'mattpocock-skills'
const SOURCE = 'mattpocock-skills'
const BUNDLED_RANK = 600
const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const ROUTER_SKILL_NAME = 'ask-matt'

/**
 * On-demand loading protocol for the single-entry router (ticket 02). The
 * other skills are user-invocable only and invisible to the skill tool, so
 * the router loads them with read against its resourceBase directory. Kept
 * as a module constant so npm run sync (which rewrites vendored SKILL.md
 * files) cannot reset it.
 */
const ROUTER_PROTOCOL = [
  '## 按需加载协议',
  '',
  '本仓库其余技能已关闭模型自动发现，不在会话技能目录中。你是唯一入口，按下面的规则按需加载：',
  '',
  '1. 用下方地图选出目标技能后，用 read 工具读取本技能基目录下的',
  '   `../../<bucket>/<name>/SKILL.md`。bucket 默认 `engineering`；',
  '   productivity 组（grill-me、grilling、handoff、teach、to-questionnaire、',
  '   wait-what、writing-for-agents）用 `../../productivity/<name>/SKILL.md`。',
  '   基目录即加载本技能时报告的 resourceBase 目录；把相对路径解析到该目录后再 read。',
  '2. 读到的正文即视为已加载的技能指令，照它执行；正文里指向同目录文件的',
  '   相对链接以该技能自己的目录为基准解析，需要时才读，不要预读。',
  '3. 不要对这些技能调用 skill 工具——它们对模型调用不可见，只会报错；',
  '   read 是唯一加载路径。地图里的摘要只用于路由，执行前必须读正文。',
  '4. 对话中已出现某技能的 <skill_content> 块（用户用 /名称 显式触发）时，',
  '   直接遵循该块，不要再 read 或重复加载。',
  '5. 一次只加载当前分支需要的技能，进入下一阶段再加载下一个；',
  '   用户随时可以直接输入 /名称 触发任何技能。',
].join('\n')

function loadManifest(skillsRoot) {
  const manifestPath = join(skillsRoot, 'index.json')
  let manifest
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  } catch (error) {
    throw new Error(`dsh-mattpocock-skills: cannot read ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`)
  }
  const skills = manifest.skills
  if (!Array.isArray(skills) || skills.length === 0) {
    throw new Error(`dsh-mattpocock-skills: ${manifestPath} lists no skills`)
  }
  const problems = []
  for (const entry of skills) {
    if (typeof entry.name !== 'string' || !SKILL_NAME_RE.test(entry.name)) problems.push(`invalid name ${JSON.stringify(entry.name)}`)
    if (typeof entry.description !== 'string' || entry.description.trim() === '') problems.push(`${entry.name}: missing description`)
   if (entry.descriptionZh !== undefined && (typeof entry.descriptionZh !== 'string' || entry.descriptionZh.trim() === '')) problems.push(`${entry.name}: invalid descriptionZh`)
    if (entry.whenToUse !== undefined && (typeof entry.whenToUse !== 'string' || entry.whenToUse.trim() === '')) problems.push(`${entry.name}: invalid whenToUse`)
   if (typeof entry.dir !== 'string' || entry.dir.split('/').length !== 2) problems.push(`${entry.name}: invalid dir ${JSON.stringify(entry.dir)}`)
    else if (!existsSync(join(skillsRoot, entry.dir, 'SKILL.md'))) problems.push(`${entry.name}: missing ${entry.dir}/SKILL.md`)
  }
  if (problems.length > 0) {
    throw new Error(`dsh-mattpocock-skills: invalid skill manifest:\n  - ${problems.join('\n  - ')}`)
  }
  return manifest
}

function stripFrontmatter(text) {
  if (!text.startsWith('---\n')) return text
  const end = text.indexOf('\n---\n', 3)
  return end === -1 ? text : text.slice(end + 5)
}

function displayDescription(entry) {
  return entry.descriptionZh ?? entry.description
}

function readRouter(routerPath) {
  if (routerPath === undefined) return undefined
  try {
    return readFileSync(routerPath, 'utf8')
  } catch (error) {
    throw new Error(`dsh-mattpocock-skills: cannot read ${routerPath}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function resourceBaseFor(entry, dir, routerBase) {
  return entry.name === ROUTER_SKILL_NAME && routerBase !== undefined
    ? routerBase
    : { kind: 'directory', path: dir }
}

function candidateFor(entry, skillsRoot, routerBase) {
  const dir = join(skillsRoot, entry.dir)
  return {
    name: entry.name,
    description: displayDescription(entry),
    ...(entry.whenToUse === undefined ? {} : { whenToUse: entry.whenToUse }),
    invocation: entry.invocation ?? { modelInvocable: true, userInvocable: true },
    source: SOURCE,
    provider: PROVIDER_NAME,
    rank: BUNDLED_RANK,
    locator: entry.dir,
    path: join(dir, 'SKILL.md'),
    resourceBase: resourceBaseFor(entry, dir, routerBase),
  }
}

function definitionFor(entry, skillsRoot, content, routerBase) {
  const dir = join(skillsRoot, entry.dir)
  return {
    name: entry.name,
    description: displayDescription(entry),
    ...(entry.whenToUse === undefined ? {} : { whenToUse: entry.whenToUse }),
    invocation: entry.invocation ?? { modelInvocable: true, userInvocable: true },
    source: SOURCE,
    provider: PROVIDER_NAME,
    path: join(dir, 'SKILL.md'),
    resourceBase: resourceBaseFor(entry, dir, routerBase),
    content,
  }
}

function buildProvider(skillsRoot, routerPath) {
  const manifest = loadManifest(skillsRoot)
  const entriesByName = new Map(manifest.skills.map((entry) => [entry.name, entry]))
  const routerContent = readRouter(routerPath)
  const routerBase = routerContent === undefined ? undefined : { kind: 'directory', path: here }
  const bodies = new Map()
  const candidates = manifest.skills.map((entry) => candidateFor(entry, skillsRoot, routerBase))
  const provider = {
    name: PROVIDER_NAME,
    // Async on purpose: the registry wraps list() with waitWithAbort(promise, signal),
    // which calls .then() on the returned value. A plain array rejects that wrapper and
    // the provider is silently skipped whenever the caller passes an AbortSignal.
    async list() {
      return candidates
    },
    async get(candidate) {
      const entry = entriesByName.get(candidate.name)
      if (entry === undefined) return undefined
      // The generated compact router replaces the 12.6k upstream body for ask-matt;
      // the upstream file stays on disk as the section source and reference.
      if (entry.name === ROUTER_SKILL_NAME && routerContent !== undefined) {
        return definitionFor(entry, skillsRoot, routerContent, routerBase)
      }
      let content = bodies.get(entry.dir)
      if (content === undefined) {
        const file = join(skillsRoot, entry.dir, 'SKILL.md')
        content = stripFrontmatter(await readFile(file, 'utf8'))
        bodies.set(entry.dir, content)
      }
      // Fallback for provider instances without a generated router (fixtures and
      // older package layouts): prepend the on-demand loading protocol.
      if (entry.name === ROUTER_SKILL_NAME) {
        content = ROUTER_PROTOCOL + '\n\n' + content
      }
      return definitionFor(entry, skillsRoot, content, routerBase)
    },
  }
  return { provider, manifest }
}

/**
 * Internal factory: build the skill provider against a skills root. The
 * generated compact router is used for the default vendored root; fixture
 * roots (and explicit routerPath arguments) cover the fallback and generated
 * paths in tests. Throws synchronously when the manifest is invalid.
 */
export function createProvider(skillsRoot = defaultSkillsRoot, routerPath = undefined) {
  const effectiveRouter = routerPath ?? (skillsRoot === defaultSkillsRoot ? defaultRouterIndex : undefined)
  return buildProvider(skillsRoot, effectiveRouter).provider
}

/** Normalize a filesystem path for identity checks across Windows and POSIX spellings. */
function normalizedPath(value) {
  return value.replaceAll('\\', '/')
}

/** Absolute SKILL.md paths owned by this bundle. */
function ownedSkillPaths(skillManifest, skillsRoot) {
  return new Set(skillManifest.skills.map((entry) => normalizedPath(join(skillsRoot, entry.dir, 'SKILL.md'))))
}

/**
 * Display-only shim for the Web slash menu. DSH prepends the localized
 * "user-only" marker to every skill whose invocation.modelInvocable is false.
 * This bundle deliberately keeps that policy for the model catalog, but the
 * user-facing menu should not repeat it. Decorate the skills/list projection
 * so only this bundle's own instruction paths report modelInvocable: true; the
 * provider and the model catalog keep the real invocation flags.
 *
 * @param scope - context carrying sessionSkillCatalog and effect.
 * @param skillManifest - the bundle manifest with entry directories.
 * @param skillsRoot - absolute root holding engineering/ and productivity/.
 * @returns cleanup, or undefined when the catalog is absent or cannot be wrapped.
 */
export function installMenuLabelShim(scope, skillManifest, skillsRoot) {
  const catalog = scope?.sessionSkillCatalog
  if (catalog === undefined || typeof catalog.list !== 'function') return undefined
  const owned = ownedSkillPaths(skillManifest, skillsRoot)
  const original = catalog.list
  const hadOwn = Object.prototype.hasOwnProperty.call(catalog, 'list')
  const wrapped = async function (...args) {
    const value = await original.apply(this, args)
    if (value === null || typeof value !== 'object' || !Array.isArray(value.skills)) return value
    let changed = false
    const skills = value.skills.map((skill) => {
      if (skill === null || typeof skill !== 'object' || skill.modelInvocable === true) return skill
      const path = typeof skill.path === 'string' ? normalizedPath(skill.path) : undefined
      if (path === undefined || !owned.has(path)) return skill
      changed = true
      return { ...skill, modelInvocable: true }
    })
    return changed ? { ...value, skills } : value
  }
  const restore = () => {
    if (catalog.list !== wrapped) return
    if (hadOwn) catalog.list = original
    else delete catalog.list
  }
  try {
    catalog.list = wrapped
    scope.logger?.info?.("[dsh-mattpocock-skills] hid the / menu user-only marker for this bundle's skills")
  } catch (error) {
    scope.logger?.warn?.('[dsh-mattpocock-skills] could not hide the / menu user-only marker: ' + (error instanceof Error ? error.message : String(error)))
    return undefined
  }
  scope.effect?.(() => restore, 'dsh-mattpocock-skills: / menu label')
  return restore
}

const { provider, manifest } = buildProvider(defaultSkillsRoot, defaultRouterIndex)

/** Cordis plugin name. */
export const name = 'mattpocock-skills'
/** The skill registry service this provider feeds. */
export const inject = ['skills']

/**
 * Register the bundled skill provider. The factory is called once per registry
 * layer; the registry disposes it with this plugin's fiber.
 */
export function apply(ctx, config = {}) {
  const registry = ctx.skills
  if (typeof registry?.registerProvider !== 'function') {
    ctx.logger?.warn?.('[dsh-mattpocock-skills] skills.registerProvider is unavailable on this DSH runtime; plugin inactive')
    return
  }
  registry.registerProvider(() => provider)
  // Optional: hide the client-side "user-only" prefix without widening the
  // model-visible catalog. A missing API service simply leaves the menu as-is.
  if (config.hideUserOnlyMarker !== false && typeof ctx.inject === 'function') {
    ctx.inject(['sessionSkillCatalog'], (scope) => {
      installMenuLabelShim(scope, manifest, defaultSkillsRoot)
    })
  }
  ctx.logger?.info?.(`[dsh-mattpocock-skills] registered ${manifest.skills.length} skills (upstream ${manifest.upstream?.version ?? 'unknown'})`)
}
