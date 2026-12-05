# 11: .gitattributes 强制 LF 检出（修 windows CI）

**What to build:** windows-latest CI 失败根因：GitHub windows runner 默认 core.autocrlf=true，检出把 LF 转成 CRLF，frontmatter 解析（要求 '---\n' 开头）全灭，validate/测试连锁失败。新增 .gitattributes 声明仓库行尾约定（* text=auto eol=lf），任何平台检出均为 LF；现有 blob 本就是 LF，renormalize 应零内容变化。

**Blocked by:** None（可立即开始）

**Status:** ready-for-agent

- [ ] .gitattributes 存在，内容 * text=auto eol=lf
- [ ] git add --renormalize . 无任何内容变化
- [ ] npm test 105 绿、validate OK、manifest 重建幂等
- [ ] skills/、i18n/、manifest、package.json 零改动
