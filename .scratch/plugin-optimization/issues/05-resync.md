# 05: 上游再同步到 f72828b

**What to build:** 用 npm run sync 狗食自身，把 vendored 内容更新到上游 f72828b：14 个技能正文更新、manifest 条目无增删、NOTICE 同步点更新为 f72828b、上游版本仍 1.3.2。审查 diff 确认只有正文、manifest 与 NOTICE 变化。上游浅克隆已缓存在系统临时目录 mattpocock-skills-upstream，可复用或重新克隆。

**Blocked by:** 03（sync 包装器）, 04（校验器）

**Status:** resolved

- [x] manifest syncedFromCommit 为 f72828b 完整哈希，syncedAt 为同步运行当日的 UTC 日期（本次 2026-12-05）
- [x] git diff 仅涉及 14 个技能文件夹正文（17 文件 +39/-31）、manifest、NOTICE
- [x] npm test 与校验器全绿
- [x] 中文描述条目不变（无新技能）

## Comments

- 2026-12-06 impl-05：狗食 npm run sync，走默认真实网络浅克隆路径（git clone --depth 1 → 临时目录 dsh-mattpocock-sync-Td9Vkk），未用缓存回退。实跑前 git ls-remote 核实上游 HEAD 仍为 f72828b1963140a33111a18bb3c4c64ebac305bc。
- syncedAt 裁决（lead，2026-12-06，选项 B）：脚本语义为 UTC 日期（toISOString 取前 10 位）；本次运行本地 2026-12-06 01:36 (+08:00) = UTC 2026-12-05，故 syncedAt=2026-12-05。原措辞「syncedAt 为当日（2026-12-06）」是按本地日期落笔的误差，验收意图为「记录本次同步运行当日」，第 1 条措辞已修订。未用 TZ 环境偏移，未改任何代码。
- 计数更正（lead 裁决，2026-12-06）：上游权威 diff（缓存克隆内 git diff 4ae2317..f72828b -- skills/engineering skills/productivity）实为 14 个文件夹、17 文件、+39/-31：12 个单文件技能 + domain-modeling 3 文件 + setup-matt-pocock-skills 2 文件。「15 个技能」为上游侦察报告计数笔误。已修订本工单验收第 2 条与 spec Further Notes；What to build 行同一笔误一并更正。
- 取证：52 个 vendored 文件与上游 f72828b checkout 逐字节 cmp 一致；npm test 72/72 绿（sync 前后各一次）；validate OK (27 skills)；i18n/zh.json 未动；27 条 manifest 条目、中文描述与调用策略逐项比对不变；index.json 仅 upstream 块两行变化；NOTICE 仅 Commit 行变化，Upstream plugin version 仍 1.3.2。红绿证据：sync 前 6 条验收断言失败（exit 1），sync 后全部通过（exit 0）。
- 交付 commit：32c6749ae68b56063bf4dd5303b50f1b2e657ce2（ticket/05-resync，基于集成分支 c1dbd80）。
