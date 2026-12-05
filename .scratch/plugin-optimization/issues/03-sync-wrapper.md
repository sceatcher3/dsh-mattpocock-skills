# 03: 同步脚本测试 + npm run sync 包装器

**What to build:** `npm run sync` 一条命令完成上游再同步：默认浅克隆上游到临时目录，支持 `--upstream <path>` 覆盖上游源（离线夹具/测试）；读取克隆 HEAD 作为 UPSTREAM_COMMIT；调用同步脚本完成复制与 manifest 重建；随后更新 NOTICE 的同步点 commit 与日期。同步脚本获得夹具测试：按 promoted 清单复制、排除 agents/、manifest upstream 块正确、坏相对链接告警、缺 SKILL.md 或非法桶失败。

**Blocked by:** 02（共享元数据库）

**Status:** ready-for-agent

- [ ] npm run sync -- --upstream <夹具上游> 离线端到端成功并更新 NOTICE
- [ ] 同步脚本失败路径有测试覆盖
- [ ] npm test 全绿
- [ ] 真实用法（无参数）写入 README 与 RELEASING
