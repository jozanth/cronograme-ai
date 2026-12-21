# AGENTS.md

## Repo shape
- OpenSpec-only, spec-driven workspace (`openspec/config.yaml`, `schema: spec-driven`); no app source, manifest, or build/test tooling. "Tests" here means spec validation, not code tests.
- `openspec/specs/` = approved specs; `openspec/changes/` = active proposals; `openspec/changes/archive/` = completed changes.
- `SKILL.md` (`openspec-ptbr`) is the authoritative workflow guide and applies to all explore/propose/apply/archive work here.

## Language (repo-specific)
- Write all artifacts (`proposal.md`, `design.md`, `specs/`, `tasks.md`) and responses in pt-BR.
- Keep OpenSpec structural headings and keywords in English — `ADDED`, `MODIFIED`, `REMOVED`, `SHALL`, `MUST`, `WHEN`, `THEN`. Do not translate them.

## Rules that differ from defaults
- Every `proposal.md` must include a mandatory "Fora de escopo" section.
- Never edit source code during `explore` or `propose`.
- At the end of `apply`, validate and summarize the changes.

## Verification & CLI gotcha
- Run `openspec validate --all --strict --no-interactive` — this is the test step `SKILL.md` refers to.
- From this repo's UNC path in PowerShell, the `openspec` `.ps1` shim is blocked by execution policy and the `.cmd` shim fails because CMD rejects UNC working directories. Invoke the JS entrypoint directly instead:
  `node "C:\Users\Joels\AppData\Roaming\npm\node_modules\@fission-ai\openspec\bin\openspec.js" <args>`
