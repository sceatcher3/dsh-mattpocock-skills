# Spec: 插件全面优化（v0.4.0）

Status: ready-for-agent

## Problem Statement

插件已可安装可用（v0.3.2，27 个技能在 desktop profile 注册并验证），但仓库不能自证正确：发布流程依赖仓库外的校验器，没有自动化测试与 CI；上游同步全靠手动且无法感知漂移；vendored 内容已落后上游 23 个提交（15 个技能有正文变更）。用户希望在不改变对外行为的前提下，尽可能优化这个插件。

## Solution

冻结插件对外行为与目录布局，把优化集中在工程面与内容新鲜度：

1. 工程自包含：校验器进仓库、node:test 单元测试、GitHub Actions CI。
2. 同步机制：一条命令完成上游再同步（克隆 → 同步 → NOTICE 同步点更新）；月度 CI 漂移检查自动开 issue。
3. 内容再同步：vendored skills 更新到上游 f72828b。
4. 发布 v0.4.0：scratch profile 验证、tag + push、更新本机 desktop profile。

## User Stories

1. As a 插件用户, I want 升级后 27 个技能的注册行为完全不变, so that 现有工作流不被破坏。
2. As a 插件用户, I want 技能正文与上游最新一致, so that 获得 implement-spec 委派、code-review merge-base 等改进。
3. As a 仓库维护者, I want 一条命令完成上游再同步, so that 不必手动克隆与设置环境变量。
4. As a 仓库维护者, I want 同步自动更新 NOTICE 同步点, so that 署名记录与事实一致。
5. As a 仓库维护者, I want 每月收到上游漂移通知, so that 不必自己盯上游。
6. As a 仓库维护者, I want 漂移通知是 issue 而非自动 PR, so that 新技能的中文描述有人工补齐环节。
7. As a 仓库维护者, I want 校验器在仓库内, so that 全新克隆即可完成发布检查。
8. As a 仓库维护者, I want npm test 覆盖提供者注册与工具脚本, so that 重构有回归安全网。
9. As a 仓库维护者, I want push/PR 自动跑校验、测试、manifest 一致性与 pack, so that 坏提交进不了 main。
10. As an AFK agent, I want 每张工单声明阻塞边与验收标准, so that 按依赖顺序抓取工作。
11. As an AFK agent, I want 测试接缝是提供者接口与工具 CLI, so that 用夹具验证行为而不触碰真实技能内容。
12. As a 下游安装者, I want 从仓库 URL 安装 v0.4.0 后 27 个技能全部加载, so that 升级路径与文档一致。
13. As a 下游安装者, I want 发布 tarball 先在 scratch profile 验证, so that 发布物被证明可安装。
14. As a 仓库维护者, I want manifest 重建字节级幂等, so that CI 能发现未提交的 manifest 漂移。
15. As a 仓库维护者, I want 两个工具脚本共享同一元数据解析库, so that frontmatter 规则只改一处。
16. As a 插件用户, I want 中文描述与调用策略保持原样, so that / 菜单与模型目录体验不变。
17. As a 仓库维护者, I want 发布文档与真实命令一致, so that 下次发布不依赖隐性知识。
18. As a 本机 DSH 用户, I want desktop profile 的 bundle 更新到新版, so that 本机立即用上优化成果。

## Implementation Decisions

- 行为冻结：提供者名称、rank 600、全部技能双可调用（model + user）、中文描述、惰性加载、目录布局不变。
- 运行时入口提取内部工厂 createProvider(skillsRoot) 以支持夹具技能树测试；apply(ctx) 对外契约不变。
- 预重构：两个工具脚本中重复的 frontmatter 解析与 i18n 描述校验抽为共享技能元数据库，两脚本改用，行为不变。
- 校验器检查包完整性：files/exports 声明的文件存在、manifest 与磁盘技能及 i18n 一致、frontmatter 可解析、技能正文相对链接完整、shell 助手在 git index 中可执行；失败非零退出并给出可读错误。
- 同步包装器：默认浅克隆上游到临时目录；支持本地路径覆盖上游源（离线/测试）；以克隆 HEAD 作为 UPSTREAM_COMMIT；同步后更新 NOTICE 的同步点与日期；不做自动翻译。
- 漂移检查：月度定时 CI（支持 workflow_dispatch 手动触发）对比上游 HEAD 与 manifest 的 syncedFromCommit，漂移时开 issue，正文含提交摘要列表 + compare 链接；摘要经 GitHub compare API 在 workflow 的 github-script 内只读获取（公共仓库，不克隆上游），API 失败时优雅回退为仅链接；摘要组装逻辑在漂移脚本内，离线夹具可测；不开自动 PR。
- CI：push/PR 跑测试、校验器、manifest 重建一致性、npm pack 冒烟；纯 node，无第三方运行时依赖。
- 版本 0.4.0；发布按 RELEASING 流程：scratch profile 验证 → tag → push → 验证仓库 URL 安装路径。
- 实施在集成分支 v0.4.0-optimization 上进行，发布时快进 main；起点 commit 560e51e 作为 code-review 固定点。
- 跟踪器为本地 markdown：spec 与工单在 .scratch/plugin-optimization/，每张工单一个文件，阻塞边用文本声明。

## Testing Decisions

- 好测试只断言外部行为：提供者 list/get 的输出契约、CLI 的退出码与产物；不断言内部实现细节。
- 两个接缝族：S1 提供者（stub ctx + 内部工厂指向夹具技能树）；S2 工具 CLI（子进程 + 夹具目录）。
- node:test 内置运行器，npm test 入口；夹具建在临时目录，不污染仓库。
- 仓库无既有测试（无 prior art）；提供者测试以 README 记录的真实注册表离线验证行为为参照（async list、AbortSignal 包装）。
- manifest 幂等性用字节级比较断言。
- CI 的全部命令先本地预跑；workflow 真实运行在发布 push 时验证。

## Out of Scope

- 任何对外行为变更（调用策略收紧、rank 调整、提供者拆分等）。
- 目录布局重组。
- npm registry 发布（保持仓库 URL 直装）。
- 自动同步 PR、新技能中文描述的自动翻译。
- in-progress / misc / deprecated 桶与未 promoted 技能（如 perfect-docs）。
- 技能正文改写（vendored 内容保持 verbatim）。

## Further Notes

- 上游事实（已核实）：HEAD f72828b（2026-12-05），插件版本仍 1.3.2；自同步点 4ae2317 以来 23 个提交触及 promoted 区域，14 个技能正文变更（17 文件 +39/-31），无增删改名。
- 上游浅克隆已缓存在系统临时目录 mattpocock-skills-upstream 下，工单 05 可复用。
- push 鉴权与插件管理器操作可能需要人工，遇到即停下交给用户。
- 实施完成后跑 /code-review（对起点 560e51e）与 /retro。
- 审查裁决（工单 08）：「同标题 issue 评论去重」与「workflow_dispatch 手动触发」记录为已接受的补充；两套链接检查规则的差异（validate 跳代码围栏/锚点/外部链接并把断链当错误，sync 不跳围栏且把 SKILL.md 链接标记为非致命警告）属有意设计，已在两处代码注释注明；meta() 错误方言适配器为冻结决策背书，保留不动。
