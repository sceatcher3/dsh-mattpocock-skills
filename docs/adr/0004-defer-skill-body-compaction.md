# Defer compact skill-body editions

## Context

The remaining token cost after the router work is in selected skill bodies: `wayfinder` 2,795 tokens, `writing-for-agents` 2,349, `diagnosing-bugs` 2,034, `teach` 1,997, `setup-matt-pocock-skills` 1,861 under the reference tokenizer. A compact-edition split could move reference sections behind pointers, but the largest bodies are operational step-by-step instructions rather than appendices: `wayfinder`'s ticket templates are needed while charting, and `diagnosing-bugs`'s loop guidance is needed while diagnosing. A naive split would add reads without reliably reducing the loaded total, and it would require a generated fork of vendored content.

## Decision

Keep every vendored `SKILL.md` verbatim in 0.6.0. The token report budgets the largest body and fails on drift, but it does not rewrite or split skill bodies. Revisit compact editions only if upstream starts publishing machine-readable reference sections or if a measured spike shows a 30%+ reduction with no added reads on the critical path.

## Considered Options

- Split the top three bodies by headings now: risks dropping needed context and adds pointer reads; measured gains are not established.
- Rewrite skill bodies into local compact forks: directly contradicts the vendored-skills invariant and creates permanent re-sync conflicts.
- Keep vendored bodies and budget them (chosen): preserves fidelity and keeps the cost visible.

## Consequences

- Flows that load a large skill still pay 2-3k tokens for it; the router is no longer the dominant cost in those flows.
- Any future compact-edition work needs its own ADR, a generated (never hand-edited) source, and a route that leaves `/name` on the verbatim body.
