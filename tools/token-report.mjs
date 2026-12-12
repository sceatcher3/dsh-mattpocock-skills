// Token-budget report for the model-visible surfaces of this bundle.
// Zero dependencies: character-class estimation keeps CI install-free.
// Usage: node tools/token-report.mjs [--check] [--json] [package-root]
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const defaultRoot = join(here, '..')
const ROUTER_SKILL = 'ask-matt'

function isCjkCodePoint(code) {
  return (code >= 0x2e80 && code <= 0x2fff) ||
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0x3040 && code <= 0x30ff) ||
    (code >= 0x3100 && code <= 0x312f) ||
    (code >= 0x31a0 && code <= 0x31bf) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef)
}

/** CJK-aware estimate: one token per CJK character, one token per four other characters. */
export function estimateTokens(text) {
  let cjk = 0
  let other = 0
  for (const character of text) {
    const code = character.codePointAt(0)
    if (isCjkCodePoint(code)) cjk += 1
    else other += 1
  }
  return cjk + Math.ceil(other / 4)
}

/** DSH's own fixed-density heuristic, printed for parity with the session meter. */
export function dshHeuristicTokens(text) {
  return Math.ceil(text.length / 4)
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error('token-report: cannot read ' + path + ': ' + (error instanceof Error ? error.message : String(error)))
  }
}

/** Same <skill_content> shape the registry renders, including the resource hint. */
function wrapSkill(name, base, body) {
  return [
    '<skill_content name="' + name + '">',
    '<skill_resources>',
    'Base directory for this skill: ' + base,
    'Resolve relative paths mentioned by this skill against the base directory before using them. Load referenced resources only as needed.',
    '</skill_resources>',
    '',
    '<skill_instructions>',
    body,
    '</skill_instructions>',
    '</skill_content>',
  ].join('\n')
}

export function collectReport(root = defaultRoot) {
  const manifest = readJson(join(root, 'skills', 'index.json'))
  const routerPath = join(root, 'router', 'index.md')
  if (!existsSync(routerPath)) throw new Error('token-report: missing ' + routerPath + ' (run npm run router)')
  const routerBody = readFileSync(routerPath, 'utf8')
  const routerWrapped = wrapSkill(ROUTER_SKILL, root, routerBody)

  const modelInvocable = manifest.skills.filter((entry) => entry.invocation && entry.invocation.modelInvocable === true)
  const catalogText = modelInvocable
    .map((entry) => '- `' + entry.name + '`: ' + (entry.descriptionZh ?? entry.description))
    .join('\n')

  const bodies = new Map()
  const skillBodies = []
  for (const entry of manifest.skills) {
    if (entry.name === ROUTER_SKILL) continue
    const body = readFileSync(join(root, 'skills', entry.dir, 'SKILL.md'), 'utf8')
    bodies.set(entry.name, body)
    const wrapped = wrapSkill(entry.name, join(root, 'skills', entry.dir), body)
    skillBodies.push({
      name: entry.name,
      chars: body.length,
      tokens: estimateTokens(wrapped),
      dshTokens: dshHeuristicTokens(wrapped),
    })
  }

  const flowsConfig = readJson(join(root, 'tools', 'router-flows.json'))
  const routerTokens = estimateTokens(routerWrapped)
  const flows = flowsConfig.flows.map((flow) => {
    const primary = flow.primary ?? flow.steps[0]
    const found = skillBodies.find((item) => item.name === primary)
    return { name: flow.name, tokens: routerTokens + (found === undefined ? 0 : found.tokens) }
  })

  const sectionsDir = join(root, 'router', 'sections')
  const sections = existsSync(sectionsDir)
    ? readdirSync(sectionsDir).filter((file) => file.endsWith('.md')).map((file) => ({
      file,
      tokens: estimateTokens(readFileSync(join(sectionsDir, file), 'utf8')),
    }))
    : []

  const skillBodyMax = skillBodies.length === 0 ? undefined : skillBodies.reduce((max, item) => item.tokens > max.tokens ? item : max)
  const flowMax = flows.length === 0 ? undefined : flows.reduce((max, flow) => flow.tokens > max.tokens ? flow : max)
  const sectionsTotal = sections.reduce((sum, section) => sum + section.tokens, 0)
  const allBodyChars = skillBodies.reduce((sum, item) => sum + item.chars, 0)
  const allBodyTokens = skillBodies.reduce((sum, item) => sum + item.tokens, 0)

  return {
    root,
    catalogEntry: {
      tokens: estimateTokens(catalogText),
      dshTokens: dshHeuristicTokens(catalogText),
      text: catalogText,
    },
    router: {
      chars: routerBody.length,
      tokens: routerTokens,
      dshTokens: dshHeuristicTokens(routerWrapped),
    },
    skillBodies,
    skillBodyMax,
    flows,
    flowMax,
    sections,
    sectionsTotal,
    allBodies: { chars: allBodyChars, tokens: allBodyTokens },
  }
}

const BUDGET_KEYS = {
  catalogEntry: (report) => report.catalogEntry.tokens,
  router: (report) => report.router.tokens,
  skillBody: (report) => report.skillBodyMax === undefined ? 0 : report.skillBodyMax.tokens,
  flow: (report) => report.flowMax === undefined ? 0 : report.flowMax.tokens,
  sectionsTotal: (report) => report.sectionsTotal,
}

export function checkBudgets(report, budget) {
  const failures = []
  for (const [key, read] of Object.entries(BUDGET_KEYS)) {
    const limit = budget[key]
    if (typeof limit !== 'number' || !Number.isFinite(limit)) continue
    const actual = read(report)
    if (actual > limit) failures.push({ key, actual, limit })
  }
  return failures
}

function formatReport(report) {
  const rows = [
    ['catalog entry (marginal)', report.catalogEntry.tokens, report.catalogEntry.dshTokens],
    ['router load', report.router.tokens, report.router.dshTokens],
    ['largest skill body', report.skillBodyMax === undefined ? 0 : report.skillBodyMax.tokens, report.skillBodyMax === undefined ? 0 : report.skillBodyMax.dshTokens],
    ['largest flow', report.flowMax === undefined ? 0 : report.flowMax.tokens, '-'],
    ['router sections total', report.sectionsTotal, '-'],
    ['all skill bodies', report.allBodies.tokens, '-'],
  ].map(([label, tokens, dsh]) => [String(label).padEnd(26), String(tokens).padStart(6), String(dsh).padStart(6)])
  const lines = [
    'surface'.padEnd(26) + '  tokens  dsh'.padStart(15),
    ...rows.map((row) => row[0] + row[1] + row[2]),
    '',
    'largest skill body: ' + (report.skillBodyMax === undefined ? '-' : report.skillBodyMax.name),
    'largest flow:       ' + (report.flowMax === undefined ? '-' : report.flowMax.name),
  ]
  return lines.join('\n')
}

function parseArgs(argv) {
  let root = defaultRoot
  let check = false
  let json = false
  for (const arg of argv) {
    if (arg === '--check') check = true
    else if (arg === '--json') json = true
    else if (arg.startsWith('-')) throw new Error('token-report: unknown flag ' + arg)
    else root = resolve(arg)
  }
  return { root, check, json }
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2))
    const report = collectReport(args.root)
    if (args.json) {
      console.log(JSON.stringify(report, null, 2))
    } else {
      console.log(formatReport(report))
    }
    if (args.check) {
      const budgetPath = join(args.root, 'tools', 'token-budget.json')
      const budget = readJson(budgetPath)
      const failures = checkBudgets(report, budget)
      if (failures.length > 0) {
        for (const failure of failures) {
          console.error('token-report: ' + failure.key + ' is ' + failure.actual + ' tokens, budget ' + failure.limit)
        }
        process.exitCode = 1
      } else {
        console.log('token budget: OK')
      }
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}
