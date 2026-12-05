# 01: 测试基建 + 提供者注册测试

**What to build:** 仓库获得 `npm test`（node:test）一条命令跑绿提供者注册的全部行为测试：stub ctx 捕获 apply(ctx) 注册的提供者；list() 返回 27 个候选（名称、中文描述、rank 600、source、双可调用、resourceBase）；list() 为 async 且兼容注册表的 AbortSignal 包装（对返回值调 .then）；get() 惰性加载正文、剥离 frontmatter、缓存命中；未知候选返回 undefined；坏 manifest（非法名称、缺描述、空列表）在加载时报错。为支持夹具技能树，从运行时入口提取内部工厂 createProvider(skillsRoot)，apply(ctx) 对外契约不变。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] npm test 退出码 0，上述全部行为有断言
- [ ] 测试用临时目录夹具，不修改真实技能内容
- [ ] apply(ctx) 对外行为与重构前一致（提供者名称、inject 不变）
- [ ] 不引入第三方运行时依赖
- [ ] 工作提交在集成分支上，信息说明交付物
