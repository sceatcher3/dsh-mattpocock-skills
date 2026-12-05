# 03: 同步脚本测试 + npm run sync 包装器

**What to build:** `npm run sync` 一条命令完成上游再同步：默认浅克隆上游到临时目录，支持 `--upstream <path>` 覆盖上游源（离线夹具/测试）；读取克隆 HEAD 作为 UPSTREAM_COMMIT；调用同步脚本完成复制与 manifest 重建；随后更新 NOTICE 的同步点 commit 与日期。同步脚本获得夹具测试：按 promoted 清单复制、排除 agents/、manifest upstream 块正确、坏相对链接告警、缺 SKILL.md 或非法桶失败。

**Blocked by:** 02（共享元数据库）

**Status:** resolved

- [x] npm run sync -- --upstream <夹具上游> 离线端到端成功并更新 NOTICE
- [x] 同步脚本失败路径有测试覆盖
- [x] npm test 全绿
- [x] 真实用法（无参数）写入 README 与 RELEASING

## Comments

- impl-03（2026-12-06）：完成。交付 commit `f055620`（分支 ticket/03-sync-wrapper，基于 v0.4.0-optimization @ 5d1c14f；报告前 `git merge v0.4.0-optimization` = Already up to date，无冲突）。`npm test`：49 pass / 0 fail（既有 34 + 新增 15）。
  - `tools/sync.mjs` + `npm run sync` 包装器：默认浅克隆 https://github.com/mattpocock/skills 到临时目录（结束后删除）；`--upstream <path>` 覆盖上游源（离线夹具/测试）；上游源带 `.git` 时读其 HEAD 作为 UPSTREAM_COMMIT（普通夹具目录回退环境变量/脚本记录的默认 commit）；调用 sync-from-checkout 完成复制与 manifest 重建，随后按 manifest upstream 块更新 NOTICE.md 的 `- Commit:` 同步点（commit + 日期，其余行不动）；同步失败传播非零退出码且 NOTICE 不变。真实网络克隆路径留给工单 05 狗食，本工单测试全部离线。
  - 测试（临时目录夹具，不触网、不改真实 skills/ 与 i18n/）：`test/sync-wrapper.test.js` 7 项——本地 upstream 端到端（复制/排除/manifest upstream 块/NOTICE 同步点）、git 夹具 HEAD 记录（优先于过期 env）、同步失败传播且 NOTICE 原样、参数与路径校验 3 项；`test/sync-from-checkout.test.js` 8 项——仅按 promoted 清单逐字节复制并清除 stale 目录、upstream 块全字段 + 无 env 时默认 commit 回退、坏相对链接与 SKILL.md 链接告警（非致命）、缺 SKILL.md / 非法桶 / 名称不符 / 路径形状失败（失败发生在复制前，既有树不受影响）。与工单 02 的 sync-meta 特征测试不重复。
  - npm 入口证据：一次性离线脚本在临时夹具包内跑 `npm run sync -- --upstream <夹具上游>`，exit 0、manifest commit 与 NOTICE 同步点断言全部通过（脚本未入库）。
  - 文档：README「Updating from upstream」改为一条命令 `npm run sync`（附 `--upstream` 覆盖用法）；RELEASING Notes 的同步 bullet 同步更新（仅动该 bullet）。package.json 仅新增 `"sync"` 一行脚本，便于与工单 04 的 `validate` 行合并。
