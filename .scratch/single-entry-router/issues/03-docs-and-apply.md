# 03: Docs, integration verification, and local profile apply

Status: resolved
Blocked by: 01, 02

## Scope

README.md, GLOSSARY.md, docs/adr/, full test suite, validator, and the
installed copy in the desktop profile (lead-owned).

## Steps

1. Update README invocation-policy sections and GLOSSARY 'Invocation
   policy' entry to describe the single-entry router.
2. Record the decision as an ADR under docs/adr/.
3. Run node --test (full), node tools/validate.mjs, rebuild determinism,
   review the complete diff.
4. Apply the change to the installed profile copy and verify the
   activation path (mechanism findings from the verification task).
