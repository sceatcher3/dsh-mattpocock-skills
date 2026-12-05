# 08: 修复 code-review 双轴发现

**What to build:** 修复双轴审查采纳的全部发现，使集成分支达到可发布状态：

1. （硬）README 的 Updating from upstream 小节：第一个 sh 代码围栏未闭合，说明文字被吞进代码块；补闭合围栏，渲染恢复正确。
2. （规格缺失）漂移 issue 正文列提交摘要：漂移 workflow 在开 issue 前经 GitHub compare API（github-script，公共仓库只读，不克隆上游）取同步点..上游 HEAD 的提交列表，issue 正文含摘要列表 + compare 链接；API 失败时优雅回退为仅链接。摘要组装逻辑进漂移脚本并可离线夹具测试（有/无提交列表两路径）。README CI 小节措辞同步。
3. （smell）桶白名单单一来源：engineering/productivity 白名单抽入共享元数据库导出，构建/校验/同步三处消费；行为不变，manifest 重建字节级一致。
4. （smell）四个工具中同名异义的 fail() 按各自语义改名（收集错误/中止/带码退出等），纯局部重命名，行为不变。
5. （smell）两套递归目录遍历助手去重，抽共享工具函数；行为不变。
6. （smell）8 个测试文件手写的夹具助手（临时目录+清理+技能树写入）抽共享 test helper，各测试文件改用；全部测试保持绿。
7. （文档裁决落地）spec 措辞修订：漂移 issue 改为「提交摘要列表 + compare 链接」；把「同标题 issue 评论去重」与「workflow_dispatch 手动触发」记录为已接受的补充；两套链接检查规则的差异（校验跳代码围栏/同步标记 SKILL.md 链接）在代码注释注明属有意设计。meta() 错误方言适配器为冻结决策背书，保留不动。

**Blocked by:** None（双轴审查已完成，可立即开始）

**Status:** ready-for-agent

- [ ] README 围栏闭合，Updating from upstream 小节渲染正确
- [ ] 漂移 issue 正文含提交摘要列表（离线夹具断言两路径），compare 链接保留，API 失败回退仅链接
- [ ] 桶白名单单一来源；fail 改名与遍历去重完成且行为不变
- [ ] 共享夹具 helper 落地，npm test 全绿（91 既有 + 新增），validate OK，manifest 重建字节级一致
- [ ] 行为冻结未破坏（提供者契约测试保持绿）；零第三方依赖
- [ ] spec 修订与代码注释落地
