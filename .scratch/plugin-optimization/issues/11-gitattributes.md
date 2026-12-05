# 11: .gitattributes 强制 LF 检出（修 windows CI）

**What to build:** windows-latest CI 失败根因：GitHub windows runner 默认 core.autocrlf=true，检出把 LF 转成 CRLF，frontmatter 解析（要求 '---\n' 开头）全灭，validate/测试连锁失败。新增 .gitattributes 声明仓库行尾约定（* text=auto eol=lf），任何平台检出均为 LF；现有 blob 本就是 LF，renormalize 应零内容变化。

**Blocked by:** None（可立即开始）

**Status:** resolved

- [x] .gitattributes 存在，内容 * text=auto eol=lf
- [x] git add --renormalize . 无任何内容变化
- [x] npm test 105 绿、validate OK、manifest 重建幂等
- [x] skills/、i18n/、manifest、package.json 零改动

## Comments

- 新增根目录 `.gitattributes`，内容恰为 `* text=auto eol=lf`。
- `git add --renormalize .` 后 `git status --porcelain` 仅出现 `?? .gitattributes`，无任何 skills/、i18n/、manifest、package.json 内容变化 —— 现有 blob 已是 LF，符合预期。
- 验证：`npm test` → tests 105 / pass 105 / fail 0（duration 18.7s）；`node tools/validate.mjs` → `validate: OK (27 skills)`；`node tools/build-manifest.mjs && git diff --exit-code -- skills/index.json` → diff_exit=0（重建幂等，27 skills）。
- 基点确认：`git merge-base --is-ancestor main HEAD` 退出码 0。
- Commit: 见 `git log --oneline -1`（ticket 11, fixes windows CI matrix）。
