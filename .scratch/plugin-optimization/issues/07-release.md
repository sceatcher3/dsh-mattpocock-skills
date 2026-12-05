# 07: 发布 v0.4.0

**What to build:** 端到端发布：bump 版本到 0.4.0 并同步文档版本引用 → npm pack → scratch profile 安装 tarball 验证 27 技能加载 → 集成分支快进 main → tag v0.4.0 → push origin main --tags → 验证 CI 绿与仓库 URL 安装路径 → 更新本机 desktop profile 的 bundle 到新版。push 鉴权或插件管理器需要人工时停下交给用户。

**Blocked by:** 05（内容再同步）, 06（CI）

**Status:** ready-for-agent

- [ ] scratch profile 安装验证通过（27 技能、正文可加载）
- [ ] 远端 main 含 v0.4.0 tag 且 CI 绿
- [ ] 本机 desktop profile 运行新版（技能目录可见）
- [ ] README 与 RELEASING 版本引用一致
