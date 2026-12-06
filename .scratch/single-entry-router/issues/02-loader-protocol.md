# 02: Prepend the on-demand loading protocol to ask-matt in index.js

Status: resolved

## Scope

index.js, test/provider.test.js only.

## Steps

1. Add a module constant ROUTER_PROTOCOL holding the protocol markdown
   (below). In get(), prepend it to ask-matt's stripped body; every other
   skill body stays byte-identical. Keep the body cache correct.
2. Tests: protocol precedes the upstream body for ask-matt; other skills
   unchanged; repeated get() stable; catalog policy assertions updated.

## Protocol text (verbatim, plus the resourceBase clarification in rule 1)

## 按需加载协议

本仓库其余技能已关闭模型自动发现，不在会话技能目录中。你是唯一入口，按下面的规则按需加载：

1. 用下方地图选出目标技能后，用 read 工具读取本技能基目录下的
   `../../<bucket>/<name>/SKILL.md`。bucket 默认 `engineering`；
   productivity 组（grill-me、grilling、handoff、teach、to-questionnaire、
   wait-what、writing-for-agents）用 `../../productivity/<name>/SKILL.md`。
   基目录即加载本技能时报告的 resourceBase 目录；把相对路径解析到该目录后再 read。
2. 读到的正文即视为已加载的技能指令，照它执行；正文里指向同目录文件的
   相对链接以该技能自己的目录为基准解析，需要时才读，不要预读。
3. 不要对这些技能调用 skill 工具——它们对模型调用不可见，只会报错；
   read 是唯一加载路径。地图里的摘要只用于路由，执行前必须读正文。
4. 对话中已出现某技能的 <skill_content> 块（用户用 /名称 显式触发）时，
   直接遵循该块，不要再 read 或重复加载。
5. 一次只加载当前分支需要的技能，进入下一阶段再加载下一个；
   用户随时可以直接输入 /名称 触发任何技能。

## Completion criteria

- get('ask-matt').content starts with '## 按需加载协议' and still contains
  the full upstream body; no vendored file is edited.
- node --test test/provider.test.js passes (fixture-based where the real
  manifest may still be regenerating under issue 01).
