# Ask Matt

Router over Matt Pocock's 27 skills. The router itself (`ask-matt`) is not listed below; only this skill is in the model catalog. Every other skill is user-invocable as `/name` and loadable on demand.

## Skills

engineering:
- `diagnosing-bugs`: 疑难 bug / 性能回归
- `grill-with-docs`: 访谈打磨方案，产出 ADR
- `triage`: 分诊 issue / 外部 PR
- `improve-codebase-architecture`: 找加深机会，出 HTML 报告
- `setup-matt-pocock-skills`: 首次配置 tracker / 标签 / 文档
- `tdd`: 测试驱动：红-绿-重构
- `to-spec`: 当前对话 → 规格
- `to-tickets`: 规格 → 曳光弹工单
- `wayfinder`: 超大雾状工作 → 决策地图
- `implement`: 按规格 / 工单实现
- `implement-spec`: 按 spec 批量实现
- `prototype`: 一次性原型回答设计问题
- `research`: 一手资料调研 → Markdown
- `domain-modeling`: 术语 / GLOSSARY / ADR
- `codebase-design`: 深模块设计词汇
- `code-review`: 规范 + 规格双轴审查
- `pr`: 写 PR 正文
- `retro`: 会话复盘
- `wizard`: 只有人能做的一次性向导

productivity:
- `grill-me`: 无仓库的访谈打磨
- `grilling`: 穷追猛问的访谈原语
- `handoff`: 对话 → 交接文档
- `teach`: 在工作区教一项技能
- `to-questionnaire`: 把决策做成问卷
- `wait-what`: 重讲上一条没讲明白的
- `writing-for-agents`: 写给 agent 的文档

## Flows

- **idea → ship**: `grill-with-docs` → `to-spec` → `to-tickets` → `implement` → `retro`
- **收到的 issue / PR**: `triage` → `to-spec` → `implement`
- **疑难 bug**: `diagnosing-bugs`
- **大而模糊的工作**: `wayfinder` → `to-spec` → `to-tickets`
- **架构维护**: `improve-codebase-architecture` → `codebase-design`
- **交接**: `handoff`
- **教学**: `teach`
- **写 agent 文档**: `writing-for-agents`

## Loading a skill

`<bucket>` is `engineering` or `productivity`. Read `skills/<bucket>/<name>/SKILL.md` relative to this skill's resource base (the package root). Read once, only for the branch in use. Do not call the `skill` tool for these names. Read companion files only when the loaded body asks for them.

## Router detail

The upstream router is split under `router/sections/`; read only the phase you need: `preamble`, `main-flow`, `on-ramps`, `codebase-health`, `vocabulary`, `phase-boundaries`, `standalone`, `precondition`.
