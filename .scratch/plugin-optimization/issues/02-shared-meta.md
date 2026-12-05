# 02: 预重构：共享技能元数据库 + manifest 构建测试

**What to build:** 把两个工具脚本中重复的 frontmatter 解析与 i18n 中文描述校验抽为共享技能元数据库，两脚本改用共享库且行为不变。manifest 构建获得夹具驱动的 CLI 测试：重建字节级幂等、保留既有顺序且新技能追加、缺失/多余中文描述失败、frontmatter 名称与文件夹不符失败、非法 frontmatter 失败。共享库本身有单元测试。

**Blocked by:** 01（测试基建与 npm test 入口）

**Status:** ready-for-agent

- [ ] npm test 绿，含共享库单测与构建 CLI 夹具测试
- [ ] 对真实仓库重建 manifest 输出字节级一致
- [ ] 两个脚本不再各自持有重复解析逻辑
- [ ] 同步脚本对外行为不变（其专项测试在工单 03）
