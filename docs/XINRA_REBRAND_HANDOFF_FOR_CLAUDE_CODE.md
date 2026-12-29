# Claude Code Handoff: Rebrand Athena to Xinra

> **Purpose:** Safely rename the existing Athena project to **Xinra** without changing its architecture, implementation status, data, or agreed product direction.
>
> **Official name:** Xinra  
> **Pronunciation:** ZIN-ruh  
> **Product description:** Your Personal AI Operating System  
> **Canonical tagline:** Your Personal AI Operating System  
> **Status:** Name decision is final. Do not reopen naming exploration unless the project owner explicitly asks.

---

## 1. Your assignment

You are working in the existing Athena repository. The owner has decided that the project is now named **Xinra**.

Your task is to perform a careful, repository-wide rebrand from **Athena** to **Xinra**. Treat this as a branding and naming migration, not an opportunity to redesign or rebuild the application.

The existing implementation is the source of truth for what has actually been built. The project blueprint is the source of truth for agreed product intent and architecture. Inspect both before editing.

### Primary outcomes

1. User-facing product identity says **Xinra**, not Athena.
2. Project documentation and developer-facing instructions consistently use Xinra where they refer to the product.
3. Application metadata, UI labels, prompts, logs, and MCP server display identity use Xinra where appropriate.
4. Existing architecture, features, APIs, database contents, storage, and deployment behavior continue to work.
5. The migration is documented, tested, and summarized.

### Non-goals

Do **not** use this task to:
- Re-architect the application.
- Change the framework, model provider, database, vector database, RAG pipeline, MCP implementation, or agent orchestration.
- Add features or agents.
- Change the current implementation phase or roadmap.
- Rewrite working code merely to make it look cleaner.
- Delete, recreate, or reset databases, Docker volumes, uploaded files, indexes, or user data.
- Change the product name to a different spelling or variant.
- Invent new brand colors, a new logo, or a new visual identity without approval.

---

## 2. Official Xinra identity

Use these values consistently:

| Property | Approved value |
|---|---|
| Product name | **Xinra** |
| Pronunciation | **ZIN-ruh** |
| Product category | Personal AI assistant ecosystem |
| Product descriptor | Your Personal AI Operating System |
| Brand character | Intelligent, thoughtful, capable, approachable |
| Visual direction | Minimal, modern, slightly futuristic |
| Domain direction (future) | `xinra.dhruvit.dev` |
| Previous name | Athena |

Use **Xinra** in normal product-facing text. Use `xinra` for lowercase technical identifiers where a name is required.

Do not use:
- XINRA as the normal written product name, except in a logo/wordmark treatment.
- XinRa, XINRA AI, XinraOS, Xinrah, or other variants.
- “Athena” as the current product name after the migration, except in historical migration notes, compatibility references, or preserved history.

Pronunciation is a brand convention, not a reason to alter the spelling. Do not rename it to Zinra.

---

## 3. First inspect; do not edit immediately

Before making changes:

1. Inspect the repository root, current Git status, active branch, and recent project structure.
2. Read the current README, project instructions (`CLAUDE.md`, `AGENTS.md`, or equivalent), environment examples, Docker Compose files, and relevant project documentation.
3. Locate the master blueprint and any previous Athena handoff/vision documents.
4. Inspect the actual frontend and backend implementation to identify where the product name appears.
5. Identify all occurrences of `Athena`, `ATHENA`, `athena`, and likely variants. Classify each occurrence before changing it.
6. Identify any uncommitted user changes. Do not overwrite or discard them.

Useful discovery commands (adapt to the repository and available tools):

```bash
git status --short
git branch --show-current
find . -maxdepth 3 -type f | sort
rg -n -i 'athena|ATHENA' . \
  -g '!node_modules' -g '!dist' -g '!build' -g '!.git' \
  -g '!venv' -g '!.venv' -g '!__pycache__'
```

Do not assume every occurrence should be replaced. For example, a historical record, migration name, third-party dependency, or old asset filename may need to remain.

After inspection, provide a short plan and list any potentially risky technical identifiers before proceeding. Continue with safe text and branding changes without waiting for approval, but ask before any potentially destructive or compatibility-breaking operation.

---

## 4. Preserve the existing product and architecture

The following product decisions remain in force. The name change does not supersede them.

### Product purpose

Xinra is a self-hosted personal AI ecosystem built for:
- Practical personal utility.
- Learning and experimentation with AI engineering.
- A shared personal intelligence environment that can grow through useful capabilities.

It is primarily a personal project and engineering laboratory, not a mass-market SaaS product. Do not introduce multi-tenant or enterprise complexity as part of this rename.

### Architecture principles

Preserve the existing architecture and the following boundaries:

> **The orchestrator routes. Agents reason. MCP exposes. Services do the work.**

- Start and remain a modular monolith unless the existing implementation and a demonstrated need justify otherwise.
- Keep the web application as the initial channel.
- Keep one shared MCP server, organized into toolsets. Do not create another MCP server just because the product has a new name.
- Keep business logic in services, not route handlers, MCP handlers, or prompts.
- Keep agents bounded, with explicit tools, data scopes, limits, and evaluations.
- Keep model, embedding, vector-store, and file-storage providers replaceable where the existing design supports it.
- Do not add speculative agents, services, frameworks, or infrastructure.

### Initial capability

The first capability is **Knowledge / Books / RAG**:
- Personal document and book library.
- Document ingestion and processing.
- Retrieval and grounded question answering.
- Source-aware answers with document and page citations.
- Honest handling of insufficient evidence and retrieval failures.

Do not change the RAG design or quality requirements during the rebrand.

### Future capability ideas

Research, learning, developer assistance, personal reflection, fitness, finance, planning, and automation are possible future directions. They are not all committed deliverables. Preserve their current status in the roadmap; do not silently promote them to active work.

### Engineering principles

Preserve:
- Useful over impressive.
- Build before abstracting.
- Reuse before reinventing.
- Evidence over hype.
- Human control and least privilege.
- Private by default.
- Visible and auditable behavior.
- Tests for meaningful behavior.
- No claims that something works unless it was actually run.

---

## 5. Rebrand scope: what to update

Inspect each area and update it when the occurrence refers to the product identity.

### A. Documentation and repository identity

Update, where present:
- `README.md`
- Main project blueprint and vision documents.
- Claude Code handoff instructions.
- `CLAUDE.md`, `AGENTS.md`, and contributor/developer instructions.
- Architecture documentation and diagrams.
- Roadmaps, setup guides, deployment instructions, and troubleshooting docs.
- Project badges, headings, diagrams, screenshots, and captions.
- Documentation site title and navigation.
- Example commands and product references.

Rename Athena-specific documentation filenames to Xinra equivalents only when it is safe and useful. If a file is referenced by scripts, links, CI, or external workflows, update all references in the same change. Do not rename every file mechanically.

Recommended new naming convention:
- `XINRA_MASTER_BLUEPRINT.md`
- `XINRA_CLAUDE_CODE_HANDOFF.md`
- `XINRA_VISION.md`

Do not create duplicate competing master documents. Prefer one canonical blueprint and update internal links.

### B. Frontend and user experience

Inspect and update:
- Browser title and metadata.
- App header, sidebar, navigation, welcome screen, login screen, and empty states.
- Product name in settings and about screens.
- Loading, error, and onboarding messages.
- Favicon metadata and manifest name/short name.
- PWA/app metadata, if present.
- Accessibility labels and image alt text.
- Any hardcoded assistant identity in UI components.

Keep the current visual design unless a name-specific layout adjustment is required. Do not redesign the UI.

### C. Backend and API

Inspect:
- FastAPI application title and description.
- OpenAPI metadata.
- Health/status responses if they expose the product name.
- User-visible error messages.
- Default assistant identity and system prompts.
- Logs and telemetry service labels.
- API documentation and example payloads.

Do not rename API routes, request fields, response fields, or public contracts just because they contain an old name. If a public contract must change, preserve backward compatibility or ask first.

### D. Agents, prompts, and MCP

Inspect:
- Default assistant name in prompts.
- Agent registry display names and descriptions.
- MCP server display name and description.
- MCP tool descriptions and examples.
- Client configuration and MCP connection labels.
- Test fixtures and prompt-evaluation datasets.

Use Xinra for the overall assistant identity. Keep specialist capability names descriptive and unchanged unless they explicitly contain Athena as a product prefix.

**Important:** Do not rename MCP tool function names, tool arguments, resource URIs, protocol identifiers, or internal Python modules automatically. These may be consumed by clients or persisted in data. Rename display labels/descriptions safely; treat protocol-level identifiers as compatibility-sensitive.

### E. Configuration, environment, and deployment

Inspect:
- `.env.example` and configuration documentation.
- Docker Compose service names, container names, image names, labels, and network names.
- Dockerfiles and build metadata.
- Nginx/Caddy/reverse-proxy configuration.
- Systemd files and local launch scripts.
- CI/CD workflows.
- Deployment scripts and health checks.
- Domain and URL references.

Do not assume a future domain is already registered or configured. `xinra.dhruvit.dev` is the intended direction only; do not change production DNS or deploy anything.

**Compatibility rule:** Do not rename existing environment variable keys, Docker volume names, database names, storage buckets, internal service DNS names, or container names if doing so could break existing deployments or lose access to data. If renaming is genuinely desirable, propose a backward-compatible transition and ask for approval before applying it.

### F. Package and source identifiers

Inspect Python package metadata, frontend package metadata, import paths, module names, and internal constants.

- Update human-readable package descriptions and display metadata.
- Do not rename Python import packages, directory names, database schemas, or internal module paths solely for cosmetic consistency.
- If a technical identifier is changed, update every import/reference and run the relevant tests.
- Avoid broad find-and-replace operations.

### G. Brand assets

The existing Athena brand pack includes an owl and crescent concept. The name decision does **not** automatically approve a new logo.

- Do not delete existing brand assets.
- Do not overwrite the original logo or icon.
- Do not invent a new symbol or claim that the owl has an approved Xinra meaning.
- Inspect how assets are used and identify which visible assets still contain the Athena wordmark.
- If the existing symbol can be used without the old wordmark, it may remain temporarily.
- If a wordmark is embedded in a raster image, do not attempt a destructive text edit. Report the asset and recommend creating a clean Xinra wordmark/SVG as a separate design task.
- Update alt text and references only when accurate.
- Keep a list of assets that still need a future brand refresh.

---

## 6. Technical migration safety rules

This is a rename, not a reset.

**Never do any of the following without explicit approval:**
- `docker compose down -v`
- Removing Docker volumes or bind-mounted data.
- Dropping or recreating PostgreSQL databases/schemas.
- Deleting or recreating Qdrant collections.
- Deleting MinIO/S3 buckets or uploaded documents.
- Reinitializing indexes or re-ingesting the library.
- Deleting migrations or rewriting migration history.
- Force-pushing, resetting, or discarding user changes.
- Rotating secrets or changing credentials.
- Changing public API contracts or external integration identifiers.

### Persistent data and migrations

A product display-name change normally does not require a database migration.

- Preserve all user records, conversations, documents, chunks, embeddings, and metadata.
- Preserve database primary keys and foreign keys.
- Preserve existing table and column names unless there is a compelling technical reason and an approved migration plan.
- Do not modify stored user content just to replace the word Athena.
- Do not rewrite historical conversation messages.
- Do not change existing document IDs, object keys, vector IDs, or storage paths.
- If a product name is stored in a configuration row, determine whether it is a display setting or a data identifier before changing it.
- If a migration is unavoidable, write a reversible migration and explain its impact before applying it.

### Backward compatibility

Where old identifiers must remain:
- Keep them as compatibility aliases.
- Add a comment explaining why they remain.
- Document the intended deprecation path, if any.
- Do not expose old branding in the current UI merely because an internal identifier remains unchanged.

---

## 7. Naming conventions going forward

Use these conventions in new or updated code:

| Context | Convention |
|---|---|
| Product in prose/UI | `Xinra` |
| Lowercase technical product identifier | `xinra` |
| Uppercase constant prefix, only when needed | `XINRA` |
| Assistant display name | `Xinra` |
| MCP server display name | `Xinra MCP Server` |
| Documentation title | `Xinra — ...` |
| Product descriptor | `Your Personal AI Operating System` |

Avoid unnecessary branding prefixes in every class, function, route, and variable. Clear domain names such as `knowledge_service`, `document_repository`, and `agent_registry` are preferable to `xinra_knowledge_service` everywhere.

---

## 8. Suggested execution sequence

Perform the migration in small, reviewable steps.

### Phase 1 — Inventory

- [ ] Check Git status and preserve existing user changes.
- [ ] Map the repository and identify the actual running application.
- [ ] Search for Athena references in source, docs, config, assets, and tests.
- [ ] Classify occurrences as user-facing, technical, historical, external, or unrelated.
- [ ] Identify data-sensitive and compatibility-sensitive identifiers.
- [ ] Present the plan and risk list.

### Phase 2 — Canonical documentation

- [ ] Update the master blueprint title and product identity to Xinra.
- [ ] Update the vision, coding-agent rules, and handoff documents.
- [ ] Preserve all agreed decisions, open questions, and roadmap statuses.
- [ ] Update internal links and document references.
- [ ] Clearly mark historical material where old naming must remain.

### Phase 3 — Application branding

- [ ] Update frontend-visible names and metadata.
- [ ] Update backend application metadata and user-visible messages.
- [ ] Update assistant prompts and agent display identity.
- [ ] Update MCP server display identity and descriptions.
- [ ] Update logs/telemetry labels where safe.
- [ ] Update manifests and favicon metadata where applicable.
- [ ] Record brand assets that need a separate redesign.

### Phase 4 — Configuration and developer experience

- [ ] Update safe environment examples and setup documentation.
- [ ] Update safe Docker labels and image metadata.
- [ ] Update scripts, CI labels, and docs links.
- [ ] Preserve data-bearing names and existing deployment compatibility.
- [ ] Update package descriptions only where appropriate.

### Phase 5 — Validation

- [ ] Run formatting/linting checks relevant to changed files.
- [ ] Run backend tests.
- [ ] Run frontend tests/build.
- [ ] Run type checks if configured.
- [ ] Validate Docker Compose configuration without destroying containers or volumes.
- [ ] Search again for remaining Athena references.
- [ ] Inspect each remaining occurrence and explain why it remains.
- [ ] Confirm no unintended API, schema, storage, or deployment changes occurred.

---

## 9. Acceptance criteria

The task is complete only when all applicable criteria are met:

### Brand consistency
- [ ] The product is called Xinra in the main UI.
- [ ] Browser title and app metadata say Xinra.
- [ ] Assistant identity and welcome messages say Xinra.
- [ ] FastAPI/OpenAPI metadata uses Xinra.
- [ ] MCP server display identity uses Xinra.
- [ ] README and canonical project docs use Xinra.
- [ ] New documentation and examples use Xinra.
- [ ] No accidental Athena branding remains in active user-facing surfaces.

### Technical safety
- [ ] Existing features behave as before.
- [ ] No database or storage data was deleted or recreated.
- [ ] No Docker volumes were removed.
- [ ] No public API contracts were broken.
- [ ] No secrets or credentials were changed.
- [ ] No unrelated dependencies or frameworks were added.
- [ ] Existing tests pass, or failures are clearly identified as pre-existing/unrelated.
- [ ] Build and configuration validation pass where available.

### Documentation and reporting
- [ ] Remaining Athena references are documented with reasons.
- [ ] Brand assets requiring a separate update are listed.
- [ ] Any compatibility aliases are documented.
- [ ] The final report lists changed files, commands run, results, and unresolved issues.

---

## 10. Final report format

When finished, provide a concise but complete report:

1. **Summary:** what was rebranded.
2. **Changed files:** grouped by docs, frontend, backend, MCP/agents, config/deployment, assets.
3. **Preserved identifiers:** old names intentionally retained and why.
4. **Validation:** exact commands run and pass/fail results.
5. **Data safety:** explicitly confirm whether databases, Docker volumes, uploaded files, vector collections, and user data were left untouched.
6. **Remaining work:** brand assets or deployment/domain updates that need separate approval.
7. **Risks:** any compatibility concerns or incomplete migration items.

Never report a test, build, or runtime check as passing unless you actually executed it and observed the result.

---

## 11. Instruction to Claude Code

Work as a careful maintainer, not an autonomous re-architect.

Inspect first. Make a plan. Preserve existing work. Apply the smallest complete set of branding changes. Keep the product's agreed architecture and roadmap intact. Protect persistent data and compatibility-sensitive identifiers. Test what you change. Report evidence, not assumptions.

**The name is settled: Athena is now Xinra. The product direction and engineering decisions remain the same.**
