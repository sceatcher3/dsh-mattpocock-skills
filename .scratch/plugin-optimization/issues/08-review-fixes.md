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

**Status:** resolved

- [x] README 围栏闭合，Updating from upstream 小节渲染正确
- [x] 漂移 issue 正文含提交摘要列表（离线夹具断言两路径），compare 链接保留，API 失败回退仅链接
- [x] 桶白名单单一来源；fail 改名与遍历去重完成且行为不变
- [x] 共享夹具 helper 落地，npm test 全绿（91 既有 + 新增），validate OK，manifest 重建字节级一致
- [x] 行为冻结未破坏（提供者契约测试保持绿）；零第三方依赖
- [x] spec 修订与代码注释落地
## Comments

- 2026-12-06 impl-08（tree=tree-1b0842f8e2aa2227, task=t08）：7 项修复全部完成，按 tdd 红-绿-重构执行。分支 ticket/08-review-fixes，提交对照：
  - fab00f0 项6：共享夹具助手 test-helpers/fixture.mjs（tempRoot/write/writeTree/skillMd；置于 test/ 之外，避免 node --test 把助手当测试文件执行），8 个测试文件全部改用。
  - 710b4f0 项1：README Updating from upstream 首个 sh 围栏补闭合；全文 14 个围栏线 = 7 对，小节渲染恢复。
  - 01124b4 项2：漂移脚本新增 --commits <path>，读取 workflow 保存的 GitHub compare API 响应，issue 正文含提交摘要列表 + compare 链接；无列表/空列表/坏文件/缺文件均回退仅链接（坏输入带 drift: warning，退出码仍 0）。新增 8 个离线夹具断言（含摘要行字面量、仅取 subject 首行）。compare API 调用只在 workflow github-script 内（只读公共上游仓库，不克隆）；用离线 stub 模拟验证了成功与 API 失败两条路径（WORKFLOW_SIM_OK）。README CI 小节与 CLI 选项措辞同步。
  - 8772fef 项3：PROMOTED_BUCKETS 单一来源（skill-meta.mjs 导出，build-manifest/validate/sync-from-checkout 三处消费）；新增导出 seam 测试；manifest 重建字节级一致。
  - 93940b9 项5：tools/walk.mjs 共享递归遍历，选项保留两套冻结行为（validate：无序/POSIX/名字跳过；sync：排序/原生分隔符/仅文件/.DS_Store 与目录跳过）；新增 5 个单元测试（含 skipDirs 不跳同名文件的判别用例）。
  - aa1c9cc 项4：fail() 按语义改名——validate→collectError（收集错误）、check-upstream-drift→exitWithError（带码退出）、sync-from-checkout→abort（中止）、sync→throwWithExitCode（抛带码错误）；纯局部重命名，错误方言与退出码不变。
  - 6ccb7fc 项7：spec 漂移措辞改为「提交摘要列表 + compare 链接」，「同标题 issue 评论去重」与「workflow_dispatch 手动触发」记录为已接受补充；validate/sync 两处 checkLinks 注释注明差异属有意设计；meta() 错误方言适配器保留不动。
- 验证：npm test 105 绿（91 既有 + 14 新增，0 失败）；npm run validate → OK (27 skills)；node tools/build-manifest.mjs 后 git diff --exit-code -- skills/index.json 通过；git merge v0.4.0-optimization → Already up to date；skills/ 与 i18n/ 相对集成分支零改动；package.json 未动，零第三方依赖；提供者契约测试保持绿。未 push，未触碰 main 与其他 worktree。
