# 05: 上游再同步到 f72828b

**What to build:** 用 npm run sync 狗食自身，把 vendored 内容更新到上游 f72828b：15 个技能正文更新、manifest 条目无增删、NOTICE 同步点更新为 f72828b、上游版本仍 1.3.2。审查 diff 确认只有正文、manifest 与 NOTICE 变化。上游浅克隆已缓存在系统临时目录 mattpocock-skills-upstream，可复用或重新克隆。

**Blocked by:** 03（sync 包装器）, 04（校验器）

**Status:** ready-for-agent

- [ ] manifest syncedFromCommit 为 f72828b 完整哈希，syncedAt 为当日
- [ ] git diff 仅涉及 15 个技能文件夹正文、manifest、NOTICE
- [ ] npm test 与校验器全绿
- [ ] 中文描述条目不变（无新技能）
