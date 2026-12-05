# 10: 落地 retro 改进（标准文件/CI 矩阵/Actions 升级/导航指针）

**What to build:** 四项环境改进，一次交付：

1. 新建 CODING_STANDARDS.md（小文件，仅判断性规则，供 code-review 审查轴读取；机械规则已有校验器/CI 强制，不要重复）：零第三方运行时依赖；vendored 技能内容只经同步脚本改动（verbatim，禁止手改）；测试夹具必须显式规范化平台相关状态（git index 模式/可执行位、路径分隔符、行尾），不得依赖 OS 隐式行为（本次 CI 事故教训）；各工具错误方言冻结；manifest 重建字节级幂等；校验器与同步脚本的链接检查差异属有意设计。
2. ci.yml 测试矩阵加 windows-latest（与 ubuntu-latest 并行；需要 bash 的步骤显式 shell: bash；命令须在 GitHub windows runner 的 bash 下可用）。
3. Actions 升级：actions/checkout@v4→v5、actions/setup-node@v4→v5（先 git ls-remote 核实 v5 tag 存在）；新增 .github/dependabot.yml（package-ecosystem: github-actions，directory: /，weekly）。
4. AGENTS.md 加一行发布导航指针（触发词前置），如「Releasing a version: follow RELEASING.md.」，不动既有 Agent skills 块。

**Blocked by:** None（可立即开始）

**Status:** resolved

- [x] CODING_STANDARDS.md 存在且仅含判断性规则（≤60 行）
- [x] ci.yml 双平台矩阵 + actions v5；dependabot.yml 语法有效
- [x] AGENTS.md 指针一行，既有块未动
- [x] npm test 105 绿、validate OK、manifest 重建幂等
- [x] skills/、i18n/、manifest、package.json 零改动；零新依赖；不 bump 版本（不打新 tag）

## Comments

- Implemented in worktree `dsh-mattpocock-skills-wt-10`, branch `ticket/10-retro-improvements`, commit recorded in `git log` for this ticket.
- Verified: `npm test` 105 pass / 0 fail; `node tools/validate.mjs` OK (27 skills); manifest rebuild byte-identical (exit 0); all three YAML files parse via `npx js-yaml`.
- `skills/`, `i18n/`, `skills/index.json`, `package.json` untouched (`git diff --quiet` clean); no new dependencies; no version bump.
