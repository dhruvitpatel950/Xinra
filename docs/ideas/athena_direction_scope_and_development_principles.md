> **Merged on 28 December 2026.** The useful points are in the [master blueprint](../ATHENA_MASTER_BLUEPRINT.md), which has priority. Kept for reference.

# Athena AI Assistant — Direction, Scope & Development Principles

**Document type:** Product direction and engineering guardrails  
**Status:** Living reference  
**Purpose:** Keep Athena's long-term vision ambitious without allowing current development to become fragmented.

---

## 1. Overall Direction

Athena is intended to become a personal AI platform composed of a main assistant, specialist agents, shared infrastructure, and eventually dedicated workspaces for individual agents.

The direction is coherent. The main risk is not the architecture itself; it is scope creep: attempting to build too many future capabilities before the current core is reliable.

The guiding principle is:

> Explore broadly, design for future growth, but implement in a focused sequence.

This document records development principles. It does not replace the Master Blueprint or authorize an immediate architecture redesign.

## 2. The Platform Model

Athena's long-term structure has five parts:

1. **Main Assistant / Orchestrator** — the primary entry point for requests that may involve one or more specialist agents.
2. **Specialist Agents** — agents with their own responsibilities, instructions, reasoning patterns, and workflows.
3. **Centralized MCP Server** — one MCP server exposing tools for Athena's agents, with access limited to the tools each agent is permitted to use.
4. **Shared Foundation** — common infrastructure and services such as databases, object storage, retrieval, knowledge, and other reusable capabilities.
5. **Agent Library and Workspaces** — a future user-facing experience for discovering, launching, and working with agents individually.

These parts should work together rather than become separate, duplicated implementations.

## 3. Keep Three Concepts Separate

A useful design distinction is:

- **Agent:** the intelligence, instructions, responsibilities, and workflows.
- **Agent tools:** the operations and integrations the agent can use, exposed through the centralized MCP server or other approved interfaces.
- **Agent workspace:** the user-facing pages, features, and data associated with that agent.

A workspace is not the agent itself. An agent should not depend on a particular chat page or UI to perform its core work.

This separation allows an agent to be invoked through the orchestrator now and exposed through its own workspace later.

## 4. Agent Library and Individual Workspaces

In the future, Athena may include an Agent Library where users can discover and launch available agents.

Each agent may have a dedicated workspace containing relevant pages, tools, history, and data.

Examples:

### Book Agent workspace

Possible features include:

- Book Library
- Book discovery and recommendations
- Book search
- Reading tracker and history
- Notes, highlights, and insights
- Book-specific chat and question answering
- Reading progress and analytics

These are workspace features, not automatically separate agents. Use a specialist agent when reasoning or agentic workflows add real value; use ordinary application logic for straightforward operations such as CRUD, tracking, and display.

### Researcher Agent workspace

Possible features include:

- Research dashboard
- AI and technology radar
- Research library
- Saved reports
- Research history
- Topic monitoring and briefings

### Psychology Companion workspace

Possible features include:

- Private conversation space
- Personal journal and reflections
- Reflection history
- Psychology learning resources
- Exercises and activities
- Personal progress and themes over time

A psychology companion can provide reflection, education, and supportive conversation, but should not present itself as a licensed clinician or replace professional care.

These are future possibilities, not current implementation commitments.

## 5. Independent Use and Orchestrator Integration

An agent should be usable in two ways:

1. **Through Athena's orchestrator:** the user makes a general request and the orchestrator delegates work to the appropriate agent.
2. **Directly through its workspace:** the user opens an agent and interacts with its capabilities without first going through a general-purpose conversation.

Both entry points should use the same underlying agent capabilities and workflows. Avoid building a second copy of an agent just to support its workspace.

The workspace may provide a more focused interface and direct access to agent-specific operations, while the orchestrator remains the cross-agent entry point.

## 6. Development Lanes

Keep work separated into three lanes so that future planning does not interrupt current delivery.

### Lane 1 — Build Now

**Current priority: Book Agent.**

Focus on completing and validating the current capability before expanding the platform:

- Book Agent workflows and integration with the existing Athena flow
- PDF/book ingestion
- RAG retrieval quality
- Grounded answers and citations
- Reliable handling of book-specific content
- Testing, error handling, and a usable end-to-end experience

The goal is not merely to make the agent respond. It should be useful and reliable in real use.

### Lane 2 — Research and Design in Parallel

Continue documenting and researching future ideas without turning them into immediate implementation tasks:

- Researcher Agent
- Psychology Companion
- Agent Library
- Individual agent workspaces
- Future agent capabilities and integrations

Research can clarify requirements and identify constraints. It should not continually expand the active development scope.

### Lane 3 — Preserve Future Flexibility

While implementing current features, avoid decisions that unnecessarily block the long-term direction.

Preserve these properties where practical:

- Agents can be invoked independently of a particular UI.
- The orchestrator can route work to specialist agents.
- Agent tool access is controlled through explicit permissions or allowlists, not only prompt instructions.
- Agent-specific data and workflows have clear ownership.
- Shared services can be reused without duplicating agent logic.
- Workspace interfaces can call existing agent capabilities.
- New agents and workspace features can be added incrementally.

Do not introduce abstractions or infrastructure solely for hypothetical future needs. Add them when there is a concrete requirement or a clear low-cost design constraint.

## 7. Scope-Control Rules

Use the following rules to prevent complexity from accumulating:

1. **Finish before multiplying.** Make the current agent reliable before starting several more.
2. **Research is not a commitment.** A documented idea is not automatically a roadmap item.
3. **Do not turn every feature into an agent.** Notes, libraries, trackers, dashboards, and CRUD operations may simply be workspace features backed by normal application services.
4. **Do not duplicate intelligence.** A workspace and the orchestrator should reuse the same agent capabilities.
5. **Do not reopen settled architecture decisions without evidence.** Change a foundation when a real requirement, limitation, or measured result justifies it.
6. **Avoid speculative infrastructure.** Prefer the simplest design that meets current needs while preserving reasonable extension points.
7. **Validate end to end.** Prioritize complete user workflows over a growing count of partially implemented agents.
8. **Keep the Master Blueprint authoritative.** Record new concepts separately until they are evaluated and deliberately incorporated into the main architecture or roadmap.

## 8. A Practical Expansion Sequence

A sensible high-level sequence is:

1. Complete and validate the Book Agent.
2. Stabilize the relevant ingestion, retrieval, and knowledge workflows.
3. Use the Book Agent in real scenarios and fix weaknesses revealed by use.
4. Develop the next specialist agent when its purpose and requirements are clear.
5. Introduce the Agent Library when there are enough useful agents to make discovery and direct access valuable.
6. Add dedicated workspaces incrementally, reusing existing agent capabilities.
7. Expand shared platform features only when multiple agents or real user workflows need them.

This is a directional sequence, not a rigid schedule. Actual progress and lessons from implementation should determine timing.

## 9. How to Evaluate a New Idea

Before adding a proposed capability to active development, ask:

- What concrete user problem does it solve?
- Is it an agent responsibility, an agent tool, a workspace feature, or shared infrastructure?
- Can an existing agent or service already handle it?
- Does it need to be built now, or can it remain documented?
- What current work would it delay?
- Can it reuse existing capabilities rather than introduce a parallel implementation?
- What observable result would demonstrate that it works?

If the idea has long-term value but no immediate dependency, document it and return to the current priority.

## 10. Definition of Progress

Athena is not progressing simply because it has more agents, more pages, or more integrations.

Meaningful progress means:

- A user can complete a real task end to end.
- The responsible agent behaves consistently and stays within its scope.
- Answers grounded in stored material can be traced to relevant sources.
- Tool permissions and data boundaries are enforced.
- Failures are handled clearly.
- New capabilities reuse the platform rather than creating unnecessary duplication.

The first specialist agent should become genuinely useful before the platform expands significantly.

---

## Final Guiding Principle

**Build the current capability well. Keep future possibilities visible. Preserve the flexibility that matters. Do not let the future roadmap consume the present.**

Athena should grow through proven capabilities, not through an ever-expanding list of unfinished ideas.
