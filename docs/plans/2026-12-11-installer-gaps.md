# Installer gap repair

Goal: default local Compose setup validates/generates consistently, seeds canonical permissions automatically and cannot activate an unusable operator.

Scope: Go admin-env provider validation/rendering, Setup Console database/seed orchestration, Admin API bootstrap authorization checks, focused tests and isolated acceptance fixtures. Preserve prior Store/naming/audit edits. No public deployment, worktrees, schema changes or operational configuration edits.

1. Reproduce local provider generation and unknown-provider validation mismatch with Go tests; add a local single-instance Compose profile and reject local Kubernetes consistently.
2. Add failing installer tests for seed execution/failure. Run the canonical permissions seed through the selected workspace's permissions service, before activation; never target a host-default database or accept skipped migration/seed work as success.
3. Add missing-seed and missing-assignment bootstrap tests. Verify role definitions before creating a new operator and persisted role assignments before activation writes its marker.
4. Build the compiler and affected apps. Repeat from private empty databases with the real compiler, installer seed phase, new operator bootstrap and authenticated console-session restoration. No manual seed or SQL role injection. Record phase boundaries, image/artifact identity and clean up every private container/volume/credential.

Status: locally verified. See [the closure record](../audits/evidence/2026-12-11-installer-gap-closure/README.md). A real full core API run passed from fresh databases without manual seeding/recovery. The slice also added post-rollout readiness after the first integration attempt exposed it. Public deployments and operational secrets were untouched.
