# Family Frames project instructions

## Authority and delivery

- Follow the current request's scope. Product discussion, audit, or design does not authorize real device changes, production deployment, external exposure, or secret access.
- GitHub issues are the shared queue. Record one clear owner per coherent batch; use an isolated branch/worktree and one PR per batch. Do not push directly to main or merge without explicit approval for that individual PR or a current task-specific grant. Green CI and author review are not merge authority.
- Work through reversible blockers independently. Clarify ambiguous user requests before implementing the disputed part; continue other eligible work.
- Before starting, read current issues, PRs, and recent decisions. Resume claimed work or coordinate a documented handoff. Never let two nodes mutate the same checkout, shared runtime, or production service.
- Preserve work in a concise issue/PR/checkpoint: scope, head, tests, owners, blockers, next step. Do not manufacture work when the queue is empty.

## Work queue

1. Explicit maintainer instructions for the current task.
2. Urgent security, data-loss, or production incidents.
3. User-reported issues, oldest ready first.
4. Features and parity follow-ups, oldest ready first.
5. Agent-discovered issues by priority.

Label provenance `from: user` or `from: agent`; unlabeled issues count as user reports. Search for duplicates before filing a concrete problem with reproduction and acceptance criteria. Fix defects in your own unmerged branch there. Do not start audits simply to refill the queue. After agent-found work, prioritize a ready user or feature item.

## Verification and review

- Run focused tests, then affected shared workflows and exact-head CI. Check changes through the actual admin and display entry points, including representative old WebView and mobile layouts where applicable. Use synthetic photos and isolated test data; never use the family library for CI.
- Verify persistence after restart, independent profile settings, empty/missing provider results, authorization and absence of unintended access. A new settings control must work consistently in preview and display unless an intentional device capability difference is documented.
- An independent reviewer validates scope, evidence and regressions. Record what remains unverified; distinguish local checks, hosted CI, review, merge, image publication, installation and real-device acceptance.
- Close only completed issue scope after an authorized merge. For partial deliveries, identify the remaining acceptance criteria in the issue.

## Releases and Unraid

- Prefer a simple versioned container and ordinary stop/pull/start updates. Publish only tested exact-main images; maintain an immutable revision for rollback. Never quietly pin a normal installation indefinitely.
- Verify migrations and backup/restore on disposable data before a release changes persistent storage. Keep app data and secrets outside images and Git history.
- Standard GitHub-hosted runners for the public repo, read-only PR permissions, cancel superseded PR CI, and no privileged production credentials or persistent self-hosted runners for untrusted public PR code.
- A successful build is not a deployment. The owner controls server updates. Never remove stock Frameo software or alter firmware until the exact device can reliably display and recover after reboot.

## Public repository boundary

Share generic source and synthetic fixtures only. Read [SECURITY.md](SECURITY.md). Do not import private screenshots, real person names/IDs, photos, server addresses, credentials, logs, deployment files or machine-specific paths into this repository. Before committing, inspect the staged diff and filenames; do not rely solely on .gitignore. Use the ordinary GitHub CLI browser flow where authentication is needed; do not handle tokens as text.
