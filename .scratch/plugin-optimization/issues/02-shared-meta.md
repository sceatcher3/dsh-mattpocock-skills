# 02: 预重构：共享技能元数据库 + manifest 构建测试

**What to build:** 把两个工具脚本中重复的 frontmatter 解析与 i18n 中文描述校验抽为共享技能元数据库，两脚本改用共享库且行为不变。manifest 构建获得夹具驱动的 CLI 测试：重建字节级幂等、保留既有顺序且新技能追加、缺失/多余中文描述失败、frontmatter 名称与文件夹不符失败、非法 frontmatter 失败。共享库本身有单元测试。

**Blocked by:** 01（测试基建与 npm test 入口）

**Status:** resolved

- [x] npm test 绿，含共享库单测与构建 CLI 夹具测试
- [x] 对真实仓库重建 manifest 输出字节级一致
- [x] 两个脚本不再各自持有重复解析逻辑
- [x] 同步脚本对外行为不变（其专项测试在工单 03）

## Comments

- impl-02（2026-12-06）：完成。交付 commit `1ccf0e0`（分支 ticket/02-shared-meta，基于 v0.4.0-optimization @ b086825；报告前 `git merge v0.4.0-optimization` = Already up to date）。`npm test`：34 pass / 0 fail，退出码 0（含既有 10 个提供者测试）。
  - 交付物：`tools/skill-meta.mjs`（共享 frontmatter 解析：fields+body、unquote、注释/空行/缩进嵌套跳过、编码 SkillMetaError；i18n `loadDescriptions`/`requireDescriptions`；`NAME_RE`/`KNOWN_KEYS`）。两脚本改用共享库并各自保持错误方言：build 以 plain Error 重抛；sync 经 `fail()` 且定界符消息追加 `frontmatter delimiter` 后缀。
  - 测试：`test/skill-meta.test.js` 7 项单测；`test/build-manifest.test.js` 14 项 CLI 夹具（真实仓库副本字节级幂等×2、保留既有顺序+新技能按字母追加、缺失/多余中文描述、名称与文件夹不符、非法 frontmatter、非法文件夹名、缺描述、no skills found）；`test/sync-meta.test.js` 3 项 sync 元数据特征测试（护住本工单重构面；sync 专项套件仍归工单 03）。
  - 等价性证据：真实仓库跑 `node tools/build-manifest.mjs` 两次，`git diff --exit-code -- skills/index.json i18n/` 干净；sync 重构前后对同一夹具的 stdout/stderr/manifest 快照 diff 完全一致（含嵌套 metadata、argument-hint、disable-model-invocation、相对链接、agents 跳过）。
  - 说明：build CLI 新增可选 `[package-root]` 参数（镜像 sync 既有约定；无参默认行为不变），为临时目录夹具测试所必需；无第三方依赖、未改 package.json、真实 skills/ 与 i18n/ 内容未改动。
