---
title: "EmDash 1.7 rollout: exact Tiptap pins, migration 095 precheck"
kind: "pitfall"
status: "active"
visibility: "shared"
applies_to:
  - "apps/emdash-blog"
  - "services/provisioner"
  - "package.json"
tags: ["emdash", "fleet", "tiptap", "migrations", "pnpm"]
created_at: "2026-12-04"
updated_at: "2026-12-04"
created_by: "claude"
verified_at: "2026-12-04"
supersedes: []
superseded_by: null
---

All six EmDash tenants run `emdash-1.7.0-hotmetal.8650f6a76456` (deployed
2026-12-04, provisioner version `6cafd18b`). Check the fleet plan endpoint for
current state before relying on this.

- `@emdash-cms/admin` pins every Tiptap package exactly. Do not add a root
  `pnpm.overrides` for `@tiptap/*` to unify it with `apps/web`: the admin then
  runs against a core its extensions' exact peers reject. Two Tiptap lines (admin
  vs web) are expected. With `shamefully-hoist`, the hoisted root copy is the
  admin's, so `apps/web` must declare every Tiptap package it imports.
- EmDash migration `095_plugin_storage_unique_scope` needs a maintenance window
  only when a tenant already has a UNIQUE index on `_plugin_storage`. The forms
  plugin creates it lazily; none existed on 2026-12-04. Query `sqlite_master`
  for `CREATE UNIQUE INDEX` on that table before any rollout with 095 pending.
- `wrangler d1 info` / `time-travel info` intermittently fail against the API;
  retry them in rollout scripts, and back up one tenant per invocation so a
  flake cannot abort the batch.

## Evidence

- `docs/dependency-upgrades.md` "EmDash 1.7.0" and its production rollout record.
- Recovery manifests: `hotmetal-emdash-backups/fleet-upgrades/2026-12-04T20-37-16Z/`.
