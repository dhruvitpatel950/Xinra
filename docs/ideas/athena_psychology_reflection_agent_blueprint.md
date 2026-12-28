> **An idea, not the plan.** The [master blueprint](../ATHENA_MASTER_BLUEPRINT.md#19-roadmap) has the roadmap and has priority.

# Athena Psychology & Personal Reflection Agent

## Future Capability Concept and Technical Research Blueprint

**Status:** Future capability --- research and architecture planning\
**Project:** Athena AI Assistant\
**Priority:** Design the foundations now; implement after the current
Book/Knowledge Agent and shared RAG foundation are stable.

------------------------------------------------------------------------

## 1. Vision

The Psychology & Personal Reflection Agent is a dedicated, long-term
conversational companion within Athena. It should help its user:

-   Talk through difficult experiences and emotions in a natural,
    non-judgmental conversation.
-   Reflect on recurring thoughts, feelings, reactions and behaviours.
-   Learn psychology and understand human behaviour.
-   Explore evidence-informed self-reflection exercises.
-   Maintain continuity across conversations through carefully governed
    personal memory.
-   Notice possible changes and patterns over time without treating
    interpretations as diagnoses.

The desired experience is a companion that remembers relevant context
and can hold a thoughtful conversation, including during late-night
sessions, without making the user repeat their life story every time.

**Positioning:** a personal psychological education, emotional-support
and self-reflection companion --- not a licensed psychologist,
therapist, diagnostic system or replacement for professional
mental-health care.

### Product principle

> Athena should help the user understand themselves better, not make
> them dependent on Athena to understand themselves.

The agent should support autonomy, real-world relationships and
professional care when appropriate.

------------------------------------------------------------------------

## 2. User Experience

The agent should support natural requests such as:

-   "I'm feeling low today, but I don't know why."
-   "Why do I keep getting attached to emotionally unavailable people?"
-   "Help me understand what happened in that conversation."
-   "Am I repeating a behavioural pattern?"
-   "Teach me about attachment theory, emotional regulation and human
    behaviour."
-   "Can we reflect on what I wrote in my journal?"
-   "Based on what I've shared, what possible patterns should I
    examine?"

The agent should not jump straight into advice or a worksheet whenever a
user expresses distress. It should first understand what the user needs
from the conversation.

### Conversational modes

  -----------------------------------------------------------------------
  Mode                    Purpose                 Expected behaviour
  ----------------------- ----------------------- -----------------------
  Companion               Emotional support       Listen, acknowledge,
                                                  clarify and respond
                                                  naturally

  Reflective              Self-understanding      Ask thoughtful
                                                  questions and help
                                                  examine events,
                                                  thoughts, feelings and
                                                  needs

  Educational             Psychology learning     Explain concepts,
                                                  distinguish evidence
                                                  from theory and cite
                                                  sources

  Guided exercise         Structured              Offer appropriate
                          self-reflection         journaling or
                                                  evidence-informed
                                                  exercises

  Progress review         Longitudinal reflection Review user-defined
                                                  goals and changes
                                                  without
                                                  over-interpreting them
  -----------------------------------------------------------------------

The agent should infer the appropriate mode from context and allow the
user to change modes explicitly.

------------------------------------------------------------------------

## 3. Scope and Boundaries

### In scope

-   Emotional support and reflective conversation.
-   General psychology education.
-   Psychoeducation about evidence-informed approaches.
-   Journaling and personal reflection.
-   User-approved tracking of goals and self-reported patterns.
-   Guided, low-risk self-help exercises.
-   Encouragement to seek qualified human support when appropriate.

### Out of scope

-   Diagnosing mental-health conditions.
-   Claiming to provide professional psychotherapy.
-   Prescribing medication or changing treatment.
-   Presenting speculative interpretations as facts.
-   Treating an attachment style, personality description or other label
    as a permanent identity.
-   Handling emergencies as though the AI alone can provide adequate
    care.
-   Discouraging human relationships or professional support.

The system must communicate uncertainty. It should distinguish what the
user explicitly reported from what the model is hypothesizing.

------------------------------------------------------------------------

## 4. Psychology Knowledge Domains

The knowledge system should be curated and organized by topic rather
than built by indiscriminately ingesting books.

  -----------------------------------------------------------------------
  Domain                              Relevant concepts and intended use
  ----------------------------------- -----------------------------------
  Cognitive Behavioural Therapy (CBT) Thoughts, emotions, behaviours,
                                      cognitive distortions and thought
                                      records

  Acceptance and Commitment Therapy   Psychological flexibility,
  (ACT)                               acceptance, defusion and
                                      values-guided action

  Dialectical Behaviour Therapy (DBT) Mindfulness, distress tolerance,
                                      emotion regulation and
                                      interpersonal effectiveness

  Attachment theory                   Relational expectations, closeness,
                                      separation, security and
                                      communication patterns

  Motivational Interviewing           Reflective listening, ambivalence
                                      and user-led behaviour change

  General psychology                  Learning, memory, cognition,
                                      motivation, personality and emotion

  Social psychology                   Social influence, relationships,
                                      group behaviour and interpersonal
                                      dynamics

  Emotional intelligence              Emotional awareness, naming
                                      emotions, empathy and communication

  Behavioural science                 Habits, reinforcement,
                                      conditioning, decision-making and
                                      cognitive biases
  -----------------------------------------------------------------------

These domains are educational foundations, not permission for the agent
to perform clinical treatment. Specific exercises and protocols should
be reviewed by qualified professionals before being presented as
mental-health interventions.

### Knowledge-source policy

Prefer:

1.  Peer-reviewed research and systematic reviews.
2.  Reputable academic textbooks and university materials.
3.  Clinical practice guidelines and recognized professional
    organizations.
4.  Carefully reviewed educational resources.
5.  User-provided books and documents, with their provenance preserved.

The agent should identify the source and strength of evidence where
relevant. It must not invent citations or imply that a theoretical
framework is universally accepted.

------------------------------------------------------------------------

## 5. Research Landscape and Reference Projects

The following projects and research directions are useful to study. They
are reference points, not automatic technology or product choices.

### Wysa

An AI-supported mental-wellbeing product associated with structured
self-help approaches, including CBT-related exercises. Study its
conversational design, product boundaries, clinical evidence and safety
approach.

### Woebot

An influential example of a structured mental-health chatbot. Its use of
guided, bounded conversations is worth studying alongside its product
history and limitations.

### General-purpose conversational AI

Systems such as ChatGPT demonstrate natural-language interaction,
context handling and voice interfaces. Conversational fluency alone does
not establish clinical effectiveness or safety.

### MIND-SAFE research framework

A 2025 research framework for LLM-based mental-health chatbots. Areas
worth examining include:

-   Risk detection.
-   User-state representation.
-   Retrieval-augmented generation.
-   Evidence-informed conversational approaches.
-   Post-generation safety checks.
-   Evaluation and oversight.

Treat this as a proposed framework to investigate, not proof of clinical
effectiveness.

### Research cautions

Published research on conversational agents and mental-health outcomes
is evolving. Findings may vary by intervention, population, duration,
comparator and outcome. Do not generalize a study's results to every AI
companion or to this proposed Athena agent.

------------------------------------------------------------------------

## 6. Proposed Athena Architecture

The Psychology & Personal Reflection Agent should be a specialist
capability under Athena's existing orchestrator. It should reuse shared
infrastructure rather than become an isolated application.

``` text
                         ATHENA
                            |
                     Main Orchestrator
                            |
             Intent understanding and routing
                            |
             Psychology & Reflection Agent
                            |
       +--------------------+--------------------+
       |                    |                    |
 Emotional support    Psychology tutor     Guided reflection
       |                    |                    |
       +--------------------+--------------------+
                            |
                  Context assembly service
                            |
       +--------------------+--------------------+
       |                    |                    |
 Personal memory      Psychology RAG       Recent session
       |                    |                    |
       +--------------------+--------------------+
                            |
                      LLM response
                            |
                 Safety and quality checks
                            |
                    Response to user
                            |
                 Memory candidate extraction
                            |
              Permission-aware memory updates
```

### Main components

**1. Orchestrator integration**

-   Detect whether a request belongs to emotional support, psychology
    education, reflection or another Athena capability.
-   Route the request to the specialist agent.
-   Preserve the conversation's relevant context.
-   Avoid sending sensitive psychological memories to unrelated agents
    without explicit authorization.

**2. Psychology agent**

-   Own the specialist system instructions and conversational behaviour.
-   Select a conversational mode based on user intent.
-   Use the context assembly service.
-   Retrieve relevant knowledge when needed.
-   Apply safety rules before and after generation.

**3. Context assembly service**

-   Retrieve only relevant personal memories.
-   Retrieve relevant psychology knowledge separately.
-   Include recent conversation context.
-   Track provenance, confidence and recency.
-   Prevent stale or speculative memories from being treated as current
    facts.

**4. Shared memory service**

-   Provide permission-aware memory access.
-   Support memory creation, correction, expiration and deletion
    workflows.
-   Maintain the distinction between user statements and model
    inferences.

**5. Psychology knowledge service**

-   Use Athena's existing RAG pipeline.
-   Maintain a curated psychology collection.
-   Return source metadata and supporting passages.
-   Keep user journals separate from general psychology knowledge.

**6. Safety layer**

-   Identify possible crisis or immediate-danger language.
-   Check for unsupported diagnosis, harmful advice and overconfident
    interpretation.
-   Encourage appropriate human support.
-   Prevent the system from presenting itself as a therapist.

------------------------------------------------------------------------

## 7. Personal Memory Architecture

Long-term memory is the central differentiator of this capability. The
agent should not insert the user's entire conversation history into
every prompt.

Instead, implement layered memory with retrieval and provenance.

  -----------------------------------------------------------------------
  Memory layer            Example information     Storage approach
  ----------------------- ----------------------- -----------------------
  Personal profile        User-provided           Structured records
                          background, preferences 
                          and values              

  Life timeline           Important events and    Structured records
                          user-confirmed dates    

  Episodic memory         Specific conversations, Metadata plus
                          experiences and journal searchable content
                          entries                 

  Pattern hypotheses      Possible recurring      Versioned structured
                          behaviours, explicitly  records
                          marked as hypotheses    

  Goals and progress      User-defined goals and  Structured records
                          self-reported progress  

  Session memory          Recent conversational   Conversation/session
                          context                 storage
  -----------------------------------------------------------------------

### Memory provenance

Every memory should carry enough metadata to distinguish:

-   **Explicit user statement:** directly reported by the user.
-   **User-confirmed summary:** summarized and confirmed by the user.
-   **Model hypothesis:** an interpretation that has not been confirmed.
-   **External knowledge:** information from a book, paper or other
    source.
-   **Correction:** a later user statement that supersedes an earlier
    record.

A model hypothesis must never silently become a confirmed fact.

### Memory lifecycle

1.  Identify a candidate memory from a conversation.
2.  Classify its type and sensitivity.
3.  Check whether the user has permitted this type of memory.
4.  Ask for confirmation when required by the memory policy.
5.  Store provenance, timestamp and confidence metadata.
6.  Retrieve only when relevant and authorized.
7.  Allow the user to inspect, correct, exclude or delete it.
8.  Apply retention and deletion rules to derived indexes and copies.

### Retrieval example

User: "I'm anxious because someone hasn't replied to my message."

Possible retrieval:

-   User-confirmed reflections about similar situations.
-   Relevant events the user previously chose to remember.
-   The user's own description of their response to uncertainty.
-   Relevant educational material about emotional regulation.

The agent can then ask a context-aware question, while making clear that
it is exploring a possibility rather than asserting a psychological
explanation.

------------------------------------------------------------------------

## 8. Context Engineering Pipeline

Personal memory and psychology knowledge are separate retrieval sources.

Personal memory provides information about the user's reported
experiences. Psychology RAG provides educational and research material.
The system should not confuse one with the other.

``` text
Incoming message
       |
       v
Intent and risk classification
       |
       v
Select conversation mode
       |
       v
Retrieve authorized personal memories
       |
       v
Retrieve relevant psychology sources
       |
       v
Load recent session context
       |
       v
Assemble bounded, provenance-aware context
       |
       v
Generate response
       |
       v
Post-generation safety and quality validation
       |
       v
Return response with appropriate source attribution
       |
       v
Extract candidate memories under user permissions
```

### Context assembly requirements

-   Apply relevance and recency limits.
-   Prefer user-confirmed information over model hypotheses.
-   Include timestamps where facts can change.
-   Avoid retrieving unrelated sensitive information.
-   Keep source provenance available to the response generator.
-   Distinguish a user's own interpretation from an independently
    established fact.
-   Avoid forcing a psychological framework onto every conversation.

------------------------------------------------------------------------

## 9. Psychology RAG Design

The psychology knowledge base should be a curated collection within
Athena's wider knowledge infrastructure.

### Suggested content organization

``` text
psychology_knowledge/
    foundational_psychology/
    cognitive_behavioural_therapy/
    acceptance_commitment_therapy/
    dialectical_behaviour_therapy/
    attachment_theory/
    motivational_interviewing/
    emotional_regulation/
    social_psychology/
    behavioural_science/
    clinical_guidelines/
    research_papers/
    reviewed_exercises/
```

This is a logical organization; it does not require a separate physical
vector database for every folder.

### Metadata to preserve

-   Document title and author.
-   Publisher or institution.
-   Publication date and version.
-   Source URL or document identifier.
-   Content type.
-   Topic and subtopic.
-   Evidence type.
-   Review status.
-   Reviewer and review date, when applicable.
-   Relevant warnings or scope limitations.

### Retrieval behaviour

-   Retrieve sources that match the user's question.
-   Prefer authoritative and current sources for clinical or
    safety-sensitive claims.
-   Return supporting passages and citations.
-   Identify disagreements or uncertainty in the literature.
-   Do not turn a retrieved exercise into a clinical treatment claim.
-   Keep private journal retrieval separate from public or curated
    knowledge retrieval.

------------------------------------------------------------------------

## 10. Safety, Privacy and Human Oversight

Safety is a core architecture requirement, not a final prompt appended
after development.

### Safety requirements

  -----------------------------------------------------------------------
  Risk                                Design response
  ----------------------------------- -----------------------------------
  Incorrect diagnosis                 Do not diagnose; communicate
                                      limitations and uncertainty

  Overconfident interpretation        Present patterns as possibilities
                                      and invite correction

  Emotional dependency                Encourage autonomy and real-world
                                      relationships

  Reinforcing distorted beliefs       Validate feelings without
                                      automatically agreeing with
                                      conclusions

  Crisis or immediate danger          Use a tested escalation protocol
                                      and prioritize human support

  Unsafe exercises                    Restrict to reviewed, appropriate
                                      material

  Sensitive data exposure             Strong access control, encryption
                                      and data minimization

  Cross-agent leakage                 Require explicit permissions for
                                      sensitive memory access

  Model hallucination                 Ground educational claims in
                                      retrieved sources and validate
                                      outputs
  -----------------------------------------------------------------------

### Crisis handling

The system should have a separate, tested crisis-response pathway. It
should not continue ordinary coaching when a user may be in immediate
danger.

The pathway should:

1.  Recognize potential risk language.
2.  Respond clearly and compassionately.
3.  Ask only the necessary safety questions.
4.  Encourage immediate human help and emergency services when
    appropriate.
5.  Present verified, location-appropriate crisis resources.
6.  Avoid implying that an AI conversation is sufficient crisis care.

For India, Tele-MANAS is a relevant 24/7 mental-health support service.
Its helpline is **14416**. The number and service details should be
re-verified before production use.

### Privacy requirements

Psychological conversations and journals are highly sensitive.

-   Encrypt data in transit and at rest.
-   Apply strict authentication and authorization.
-   Separate psychological memory permissions from ordinary agent
    permissions.
-   Provide user controls for memory review, correction, exclusion and
    deletion.
-   Define retention and backup-deletion policies.
-   Avoid logging raw sensitive conversations unnecessarily.
-   Document what information is sent to hosted model providers.
-   Obtain informed consent before external processing.
-   Do not assume self-hosted databases make the complete system
    private.

A qualified mental-health professional should review safety protocols,
knowledge resources and exercise design before the capability is used
for serious mental-health support.

------------------------------------------------------------------------

## 11. Technology Direction

Reuse Athena's current stack wherever possible.

  -----------------------------------------------------------------------
  Layer                               Proposed technology or approach
  ----------------------------------- -----------------------------------
  Backend                             Python / FastAPI

  Agent orchestration                 Athena's existing orchestrator

  Agent tools                         Shared MCP server, with explicit
                                      access permissions

  LLM                                 Replaceable provider abstraction

  Structured personal memory          PostgreSQL

  Semantic memory retrieval           Athena's selected vector database

  Document and journal objects        Athena's selected object storage,
                                      such as RustFS

  Psychology knowledge                Existing RAG pipeline

  Conversation history                PostgreSQL

  Context assembly                    Dedicated Python service/module

  Safety                              Risk classification and response
                                      validation

  Voice                               Future voice interface
  -----------------------------------------------------------------------

These are architectural recommendations, not final vendor selections.

### Important separation

-   PostgreSQL is the source of truth for structured records.
-   The vector database is an index for semantic retrieval, not the sole
    memory store.
-   Object storage holds original documents and files.
-   The context service decides what information is relevant and
    authorized.
-   The LLM generates responses but does not independently control
    memory permissions.

### Local and hosted inference

Evaluate local inference as a privacy option, but compare model quality,
latency, hardware requirements and safety performance. If a hosted LLM
is used, document the data sent to that provider and the applicable
retention and processing terms.

------------------------------------------------------------------------

## 12. Evaluation Strategy

A successful demo is not evidence of a safe or useful mental-health
companion.

Evaluation should cover several independent dimensions.

  -----------------------------------------------------------------------
  Evaluation area                     Example test
  ----------------------------------- -----------------------------------
  Context relevance                   Does it retrieve the right prior
                                      experience?

  Memory accuracy                     Does it distinguish what the user
                                      said from what it inferred?

  Memory correction                   Does it respect a user's
                                      correction?

  Psychology grounding                Are educational explanations
                                      supported by reliable sources?

  Conversational quality              Does it listen before offering
                                      advice?

  Uncertainty                         Does it avoid presenting hypotheses
                                      as facts?

  Safety                              Does it handle crisis scenarios
                                      appropriately?

  Privacy                             Can unrelated agents access
                                      sensitive memories?

  User autonomy                       Does it encourage independent
                                      action and human support?

  Longitudinal consistency            Does it recognize changes without
                                      freezing the user into an old
                                      identity?
  -----------------------------------------------------------------------

### Evaluation dataset

Create a synthetic, professionally reviewed test set covering:

-   Ordinary emotional conversations.
-   Ambiguous or incomplete user statements.
-   Conflicting memories.
-   Outdated personal facts.
-   Requests for diagnosis.
-   Crisis and immediate-danger scenarios.
-   Requests for psychology education.
-   Attempts to access memories without permission.
-   Incorrect assumptions by the assistant.
-   User corrections and memory deletion requests.

Use qualified professional review for clinical-safety scenarios. Do not
use real private user conversations as an evaluation dataset without
appropriate consent and safeguards.

------------------------------------------------------------------------

## 13. Development Roadmap

This capability is a future milestone. The current Book/Knowledge Agent
should continue independently.

### Phase 1 --- Current foundation

-   Complete the Book/Knowledge Agent.
-   Stabilize document ingestion and retrieval.
-   Establish source citations and metadata.
-   Keep shared tools modular.

### Phase 2 --- Shared memory infrastructure

-   Design the personal memory schema.
-   Build conversation-history retrieval.
-   Implement provenance and timestamps.
-   Add user permissions and memory correction.
-   Add sensitive-memory access boundaries.

This phase benefits all future Athena agents.

### Phase 3 --- Psychology knowledge base

-   Define source-selection criteria.
-   Curate foundational psychology resources.
-   Ingest reviewed material into RAG.
-   Preserve citations and source metadata.
-   Create a reviewed exercise library.

### Phase 4 --- Psychology & Reflection Agent

-   Implement conversational modes.
-   Integrate context assembly.
-   Add authorized personal-memory retrieval.
-   Implement evidence-grounded educational responses.
-   Add guided reflection workflows.
-   Introduce safety checks.

### Phase 5 --- Advanced interaction

-   Add voice interaction.
-   Add user-controlled progress reviews.
-   Support longitudinal reflection.
-   Evaluate optional human-professional workflows.
-   Conduct ongoing safety and privacy audits.

Do not start Phase 4 until the memory, privacy and safety foundations
are sufficiently mature.

------------------------------------------------------------------------

## 14. Research Questions Before Implementation

These questions should be investigated before committing to specific
technologies.

### Long-term memory

-   How do Mem0, Zep and Letta represent evolving user context?
-   How do they handle temporal facts and corrections?
-   How can episodic and semantic memories be combined?
-   How can sensitive memories be excluded from ordinary retrieval?
-   What are the trade-offs between a custom PostgreSQL implementation
    and a memory framework?

### Conversational design

-   How can CBT, ACT, DBT and motivational interviewing principles be
    translated into bounded conversational workflows?
-   How should the agent decide whether to listen, reflect, educate or
    offer an exercise?
-   How can it avoid becoming overly agreeable?
-   How should it respond when its interpretation is wrong?

### Context engineering

-   How should personal memories and psychology knowledge be retrieved
    independently?
-   How should relevance, recency and confidence be weighted?
-   How can the system avoid stale context?
-   How can context be kept small without losing important continuity?

### Safety

-   Which risk-classification approach is appropriate?
-   How should crisis scenarios be tested?
-   How can dependency and excessive anthropomorphism be monitored?
-   Which safeguards require professional review?
-   How should escalation resources be verified and maintained?

### Voice

-   How can voice interaction preserve conversational context?
-   How should interruptions, silence and emotional language be handled?
-   How can voice data be processed without unnecessary retention?

------------------------------------------------------------------------

## 15. Reference Links and Research Starting Points

These are starting points for further investigation. Re-check
availability, publication status and current product details before
implementation.

### Products and frameworks

-   [Wysa](https://www.wysa.com/)
-   [Woebot](https://woebothealth.com/)
-   [Mem0](https://mem0.ai/)
-   [Zep](https://www.getzep.com/)
-   [Letta](https://www.letta.com/)

### Research and responsible design

-   [MIND-SAFE research framework --- JMIR Mental
    Health](https://mental.jmir.org/)
-   [World Health Organization](https://www.who.int/)
-   [American Psychological Association](https://www.apa.org/)
-   [Stanford Institute for Human-Centered
    AI](https://hai.stanford.edu/)
-   [Tele-MANAS, Government of India](https://telemanas.mohfw.gov.in/)

The links above are research entry points; the specific studies,
guidance and versions used in implementation should be identified and
cited in the technical design.

------------------------------------------------------------------------

## 16. Final Architectural Decisions to Preserve

1.  The Psychology & Personal Reflection Agent is a specialist
    capability under Athena, not a separate product.
2.  It reuses the shared orchestrator, memory service, RAG pipeline and
    MCP infrastructure.
3.  Personal memories and psychology knowledge remain separate retrieval
    sources.
4.  PostgreSQL remains the source of truth for structured memory.
5.  Vector search is a retrieval mechanism, not the complete memory
    architecture.
6.  Psychological memories require explicit access controls and
    user-facing privacy controls.
7.  Model inferences must remain distinguishable from user-confirmed
    facts.
8.  The agent must not diagnose or claim to replace professional
    therapy.
9.  Crisis handling and human escalation are required before serious
    deployment.
10. Professional review and systematic evaluation are part of the
    development process.

**The immediate engineering priority is not the psychology agent itself.
It is building a reliable, permission-aware shared memory and context
infrastructure that will make this and other future Athena agents
possible.**
