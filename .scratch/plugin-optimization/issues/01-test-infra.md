# 01: 测试基建 + 提供者注册测试

**What to build:** 仓库获得 `npm test`（node:test）一条命令跑绿提供者注册的全部行为测试：stub ctx 捕获 apply(ctx) 注册的提供者；list() 返回 27 个候选（名称、中文描述、rank 600、source、双可调用、resourceBase）；list() 为 async 且兼容注册表的 AbortSignal 包装（对返回值调 .then）；get() 惰性加载正文、剥离 frontmatter、缓存命中；未知候选返回 undefined；坏 manifest（非法名称、缺描述、空列表）在加载时报错。为支持夹具技能树，从运行时入口提取内部工厂 createProvider(skillsRoot)，apply(ctx) 对外契约不变。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] npm test 退出码 0，上述全部行为有断言
- [x] 测试用临时目录夹具，不修改真实技能内容
- [x] apply(ctx) 对外行为与重构前一致（提供者名称、inject 不变）
- [x] 不引入第三方运行时依赖
- [x] 工作提交在集成分支上，信息说明交付物

## Comments

- impl-01（2026-12-06）：完成。交付 commit `46c2f49`（分支 ticket/01-test-infra，基于 v0.4.0-optimization @ 31fbb14；报告前 `git merge v0.4.0-optimization` = Already up to date）。`npm test`：10 pass / 0 fail，退出码 0。
  - 交付物：`test/provider.test.js`（node:test，临时目录夹具，真实 skills/ 未改动）；`index.js` 提取内部工厂 `createProvider(skillsRoot)`（默认指向真实 skills 根，返回提供者对象；内部 buildProvider 单次加载 manifest 供 apply 日志使用）；`package.json` 仅新增 `test` 脚本，无新依赖。
  - 覆盖：stub ctx 注册（name/inject/日志）、27 候选契约（名称字面量、中文描述、rank 600、source、双可调用、resourceBase）、async list 的 .then 包装兼容、get 惰性/剥离 frontmatter/缓存命中、未知候选 undefined、坏 manifest（非法名称/缺描述/空列表/缺 SKILL.md）加载即报错；另按 README 离线验证断言 tdd 正文 3440 字符（含 frontmatter 后的前导空行，verbatim 冻结行为）。
  - 说明：按实施工单流程，工作提交在 ticket/01-test-infra，由 lead 汇入集成分支；最后一条验收项经该合并路径满足。Status 保持 ready-for-agent（分诊词表无完成态标签）。
