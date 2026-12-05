# 07: 发布 v0.4.0

**What to build:** 端到端发布：bump 版本到 0.4.0 并同步文档版本引用 → npm pack → scratch profile 安装 tarball 验证 27 技能加载 → 集成分支快进 main → tag v0.4.0 → push origin main --tags → 验证 CI 绿与仓库 URL 安装路径 → 更新本机 desktop profile 的 bundle 到新版。push 鉴权或插件管理器需要人工时停下交给用户。

**Blocked by:** 05（内容再同步）, 06（CI）

**Status:** resolved

- [x] scratch profile 安装验证通过（27 技能、正文可加载）
- [x] 远端 main 含 v0.4.0 tag 且 CI 绿
- [x] 本机 desktop profile 运行新版（技能目录可见）
- [x] README 与 RELEASING 版本引用一致

## Comments

- 版本：package.json 0.3.2 → 0.4.0；全仓（除 .scratch 历史）无 0.3.2 残留。
- RELEASING.md 步骤 3 措辞：把「update the version named in the workspace README」改为「Bump `version` in `package.json` (the repository is self-contained; no file outside it names the version)」，去掉仓库外文件依赖。
- 验证：`npm test` 105 pass / 0 fail；`npm run validate` → `validate: OK (27 skills)`；`node tools/build-manifest.mjs` 后 `git diff --exit-code -- skills/index.json` 退出码 0。
- tarball：C:/sceatcher3/Code/DSH/Module/.build/dsh-mattpocock-skills-bundle-0.4.0.tgz（105.8 kB，70 files，shasum 26411e247733e2c6ec744654d1bc4da7a2a7470f）。
- scratch 验证（主路径，dsh plugin add）：`DSH_HOME=.../Temp/dsh-scratch-07 dsh plugin --profile scratch add <tarball>` 装成 dsh-mattpocock-skills-bundle 0.4.0；`node verify-bundle-07.mjs .../profiles/scratch/node_modules/dsh-mattpocock-skills-bundle` 输出 `candidates: 27` / `tdd body chars: 3440` / `SCRATCH-VERIFY-OK`。未走回退 npm install 路径。
- 交付 commit：ticket/07-release 上本工单的 release prep 提交（见 git log -1）。
- 未做（由 lead 执行）：push origin main --tags、tag v0.4.0、CI 绿确认、本机 desktop profile 更新；故对应两项验收未勾。
- lead 发布执行（2026-12-06）：main 快进至 a7e9fc2 并 push，tag v0.4.0 首发；CI 暴露 Linux 执行位夹具缺陷（工单 09 修复，08d4284），tag 移至 08d4284 重推（发布仅数分钟、无消费者，已披露）。最终 CI：main run 47553003806 与 tag run 47553003769 均 success。本机 desktop profile 经 pnpm update（一次性 --config.minimumReleaseAge=0 覆盖，仅本 bundle 变更，其他包零改动）解析至 08d4284，安装版本 0.4.0；运行中进程激活需用户重启 DSH Desktop Beta。

