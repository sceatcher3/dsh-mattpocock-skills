# 04: 校验器进仓库 + RELEASING 自包含

**What to build:** 仓库内校验器 CLI（npm run validate）：检查 package.json files/exports 声明的文件存在、manifest 与磁盘技能及 i18n 一致、frontmatter 可解析、技能正文相对链接完整、shell 助手在 git index 中可执行；任一失败非零退出并给出可读错误。RELEASING 改用仓库内校验器，不再引用仓库外文件。校验器自身有夹具测试。

**Blocked by:** 02（共享元数据库）

**Status:** ready-for-agent

- [ ] 校验器对本仓库通过
- [ ] 对每类坏夹具（缺文件、manifest 漂移、缺中文描述、坏链接）失败并指出问题
- [ ] npm test 全绿
- [ ] RELEASING 的命令在全新克隆上可执行
