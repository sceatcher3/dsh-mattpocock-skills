# 04: 校验器进仓库 + RELEASING 自包含

**What to build:** 仓库内校验器 CLI（npm run validate）：检查 package.json files/exports 声明的文件存在、manifest 与磁盘技能及 i18n 一致、frontmatter 可解析、技能正文相对链接完整、shell 助手在 git index 中可执行；任一失败非零退出并给出可读错误。RELEASING 改用仓库内校验器，不再引用仓库外文件。校验器自身有夹具测试。

**Blocked by:** 02（共享元数据库）

**Status:** resolved

- [x] 校验器对本仓库通过
- [x] 对每类坏夹具（缺文件、manifest 漂移、缺中文描述、坏链接）失败并指出问题
- [x] npm test 全绿
- [x] RELEASING 的命令在全新克隆上可执行

## Comments

- impl-04（2026-12-06）：完成。交付 commit `710ba4e`（分支 ticket/04-validator，基于 v0.4.0-optimization @ 5d1c14f）。报告前 `git merge v0.4.0-optimization`（cd0bd50，含工单 03）→ 合并 commit `78228fa`：package.json 冲突保留双方（sync + validate 两行脚本），RELEASING.md 自动合并（第 2 节归 04，Notes 的 sync 条目归 03）。
  - 交付物：`tools/validate.mjs`（`npm run validate`，可选 `[package-root]` 参数）：检查 package.json files/exports 声明的文件存在（glob 按段匹配）、manifest 与磁盘技能及 i18n 一致（条目、目录、count、英文/中文描述）、frontmatter 可解析（复用 `tools/skill-meta.mjs`，未重复实现解析）、技能正文相对链接完整（跳过代码围栏、锚点与外部 URL；wayfinder 围栏内的示例链接不误报）、shell 助手在 git index 中为 100755。任一失败退出码 1 并逐行输出可读错误。
  - 可执行位只读 `git ls-files -s`（100755），不依赖 Windows/FUSE 工作树文件系统位；另检查 .sh 助手已被 git 跟踪、git 不可用时给出可读错误。
  - 测试：`test/validate.test.js` 23 项 CLI 夹具测试（接缝 S2：子进程 + 临时目录仓库副本 + 新建 git index，`git update-index --chmod=+x` 置位）：好夹具通过；坏夹具覆盖缺声明文件、manifest 漂移（缺条目/错 dir/count）、缺失/多余中文描述、frontmatter 损坏（缺定界符/名称不符/缺描述）、描述过时（en/zh）、坏相对链接、可执行位（100644/未跟踪/无 git）。不访问网络，真实 skills/ 与 i18n/ 只读。
  - 验证：合并后 `npm test` 72 pass / 0 fail（既有 34 + 本工单 23 + 工单 03 15），退出码 0；本仓库 `npm run validate` → `validate: OK (27 skills)`，退出码 0。
  - RELEASING 第 2 节改用 `npm run validate`，删除仓库外 `../.build/validate.mjs` 引用；pack 前加 `mkdir -p ../.build` 保证全新克隆可执行。package.json 差异仅 validate 一行脚本（合并后含 03 的 sync 行）。
