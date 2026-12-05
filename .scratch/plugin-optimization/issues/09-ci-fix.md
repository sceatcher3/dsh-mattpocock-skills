# 09: 修复 CI Linux 执行位夹具缺陷

**What to build:** CI 在 Linux 上 2 项测试失败（run 47552251321，test/validate.test.js 的 mode 100644 in the index 及其父组）。根因：repoCopy 夹具的 execBits:false 分支什么都不做，依赖 Windows core.filemode=false 让 git add 隐式记录 100644；Linux 检出保留可执行位，git add 记录 100755，校验器正确通过，测试断言失败。修复：repoCopy 对两种 execBits 取值都显式 git update-index --chmod=+x/-x 规范化 .sh 的 index 模式（平台无关）；并在 execBits:false 子测试中追加 git ls-files -s 的 100644 模式断言强化回归。校验器本身无缺陷，不改。

**Blocked by:** None（可立即开始）

**Status:** resolved

- [x] repoCopy 对 execBits 两种取值都显式规范化 index 模式
- [x] execBits:false 子测试含 index 模式断言
- [x] npm test 全绿（105+），node tools/validate.mjs OK
- [x] skills/、i18n/、manifest、package.json 零改动；零新依赖

## Comments

- 修复：`test/validate.test.js` 的 `repoCopy` 对 `execBits` 两种取值都显式 `git update-index --chmod=+x/-x` 规范化 `.sh` 的 index 模式（平台无关）；`mode 100644 in the index` 子测试新增 `git ls-files -s` 的 100644 模式断言，原有断言全部保留。
- 验证：`npm test` → 105 pass / 0 fail；`node tools/validate.mjs` → `validate: OK (27 skills)`。
- 改动范围：仅 `test/validate.test.js` 与本工单文件；skills/、i18n/、manifest、package.json 零改动，零新依赖。
