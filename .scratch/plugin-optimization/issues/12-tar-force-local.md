# 12: CI pack 冒烟 tar 加 --force-local（修 windows 盘符路径）

**What to build:** windows CI 的 Pack smoke test 失败：GNU tar 把 $RUNNER_TEMP 的盘符路径（D:\a\_temp）当远程主机语法（Cannot connect to D:）。ci.yml 的 tar -tzf 加 --force-local（GNU tar 标准选项，ubuntu 同样适用）。.gitattributes 修复后 windows 的测试/校验/manifest 步骤已全绿，仅剩此步。lead 直接实施（一词修复）；本地用 Git 自带 GNU tar 1.35 复现并验证 --force-local 生效。

**Blocked by:** None

**Status:** resolved

- [x] ci.yml tar 命令含 --force-local
- [x] 本地 GNU tar 复现：无 flag 盘符路径 exit 2，有 flag 列出 package/ 条目
- [x] 双平台 CI 重跑验证（见 Comments）

## Comments

- lead 实施：一词修复，本地 GNU tar 1.35 验证通过。
- CI 验证（lead 补记）：run 47554783922（commit 05b0ba9）ubuntu-latest 与 windows-latest 均 success；pack 冒烟 --force-local 生效。
