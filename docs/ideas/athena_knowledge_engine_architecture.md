> **Merged on 28 December 2026.** The useful points are in the [master blueprint](../ATHENA_MASTER_BLUEPRINT.md) and the [knowledge system](../KNOWLEDGE_SYSTEM.md), which have priority. Kept for reference.

# Athena Knowledge Engine
## Advanced Document Intelligence and NotebookLM-Inspired RAG Architecture

**Document type:** Technical architecture proposal  
**Status:** Proposed evolution of Athena's existing Knowledge/RAG capability  
**Scope:** PDF and document ingestion, retrieval, reasoning, citations, and book-learning workflows

---

## 1. Executive Summary

Athena's Book/Knowledge capability should evolve beyond a conventional PDF question-answering chatbot into a **personal knowledge engine**.

The goal is not to reproduce NotebookLM's proprietary internal implementation. Its complete architecture is not publicly documented. Instead, Athena should implement the capabilities that make source-grounded document analysis useful:

1. Understand document structure, not just extracted text.
2. Retrieve evidence using complementary search methods.
3. Connect information across sections and documents.
4. Reason over retrieved evidence.
5. Provide accurate, verifiable citations.
6. Recognize when the available sources do not support an answer.

The recommended approach is an **Advanced Document Intelligence System with RAG as its foundation**.

Keep Athena's existing architecture and technology choices where they remain suitable. Introduce improvements incrementally, measure their impact, and avoid unnecessary rewrites.

---

## 2. NotebookLM: What We Know and What We Should Infer

Google has not publicly documented every internal component of NotebookLM. Therefore, this proposal does not claim to describe its exact implementation.

At a capability level, NotebookLM demonstrates a combination of:

- Source and document processing.
- Retrieval-augmented generation (RAG).
- Long-context language-model reasoning.
- Source-grounded synthesis.
- Multi-document analysis.
- Citation and evidence presentation.
- More advanced research and analysis workflows.

The engineering lesson is that answer quality does not come from the language model alone. It also depends on document preparation, retrieval quality, evidence selection, context construction, reasoning, and citation validation.

A basic pipeline that extracts text, splits it into fixed-size chunks, embeds those chunks, retrieves the top five results, and sends them to an LLM is a useful baseline. It is not sufficient for reliable book-level analysis.

---

## 3. Traditional RAG vs. Advanced Document Intelligence

### 3.1 Traditional RAG

```text
PDF
 |
 v
Text extraction
 |
 v
Chunking
 |
 v
Embeddings
 |
 v
Vector database
 |
 v
Top-K retrieval
 |
 v
LLM
 |
 v
Answer
```

This can work for focused questions such as:

> According to this book, what is a Python generator?

It can struggle with questions requiring broad or connected evidence, such as:

- Explain a concept across the entire book.
- Compare two ideas discussed in different chapters.
- Identify the key concepts in a chapter.
- Connect concepts from several sections.
- Explain a topic using only the uploaded sources.
- Answer a question whose wording differs from the author's terminology.

These tasks require document structure, multiple evidence passages, and synthesis—not just nearest-neighbor retrieval.

### 3.2 Proposed advanced architecture

Athena should have four major layers:

```text
┌──────────────────────────────────────────────┐
│  1. DOCUMENT INTELLIGENCE / INGESTION        │
│  Parsing · OCR · Layout · Tables · Structure │
└──────────────────────┬───────────────────────┘
                       |
┌──────────────────────v───────────────────────┐
│  2. KNOWLEDGE REPRESENTATION                 │
│  Original files · Hierarchy · Chunks ·       │
│  Summaries · Metadata · Search indexes       │
└──────────────────────┬───────────────────────┘
                       |
┌──────────────────────v───────────────────────┐
│  3. ADVANCED RETRIEVAL ENGINE                │
│  Query analysis · Hybrid search · Reranking  │
│  Parent-child retrieval · Context assembly   │
└──────────────────────┬───────────────────────┘
                       |
┌──────────────────────v───────────────────────┐
│  4. KNOWLEDGE REASONING / ANSWER ENGINE      │
│  Evidence synthesis · Cross-source reasoning│
│  Citation verification · Abstention          │
└──────────────────────────────────────────────┘
```

---

## 4. Layer 1 — Document Intelligence and Ingestion

### 4.1 Why document structure matters

A plain text extractor can lose or weaken important relationships in a PDF:

- Chapter and section boundaries.
- Heading hierarchy.
- Tables and their headers.
- Code blocks and formatting.
- Figure captions and references.
- Page relationships.
- Reading order in multi-column layouts.

A book should not be treated as one giant text string.

### 4.2 Proposed document hierarchy

For example:

```text
Python Handbook
│
├── Chapter 1: Introduction
│   ├── 1.1 Python Basics
│   ├── 1.2 Variables
│   └── 1.3 Data Types
│
├── Chapter 2: Functions
│   ├── 2.1 Function Definition
│   ├── 2.2 Arguments
│   └── 2.3 Return Values
│
└── Chapter 3: Iterators
    ├── 3.1 Iterables
    ├── 3.2 Generators
    └── 3.3 Generator Expressions
```

Every extracted passage should retain its relationship to the source document and its location.

### 4.3 Example chunk metadata

```json
{
  "document_id": "python_handbook",
  "document_title": "Python Handbook",
  "chapter_id": "chapter_3",
  "chapter_title": "Iterators",
  "section_id": "section_3_2",
  "section_title": "Generators",
  "page_start": 142,
  "page_end": 143,
  "element_type": "paragraph",
  "content": "A generator is a function..."
}
```

Metadata should be designed around the actual parser output. Do not assume every PDF has reliable chapter labels or page mappings; retain extraction confidence and allow unknown fields.

### 4.4 Candidate technologies

| Requirement | Candidate |
|---|---|
| Text-based PDF extraction | PyMuPDF |
| OCR for scanned PDFs | OCRmyPDF / Tesseract |
| Complex layout extraction | Layout-aware document parser |
| Table extraction | Parser-specific table extraction, with validation |
| Document metadata and hierarchy | PostgreSQL |
| Original file storage | MinIO or local filesystem initially |

**Important:** Check the licenses and deployment requirements of parsing and OCR tools before adopting them. Use OCR only when needed, and preserve page-level provenance through every transformation.

---

## 5. Layer 2 — Knowledge Representation

Do not store only embeddings. Maintain several complementary representations of each document.

### 5.1 Recommended representations

1. **Original document:** The unchanged source file.
2. **Extracted elements:** Text, tables, headings, code blocks, captions, and page references.
3. **Document hierarchy:** Document → chapter → section → subsection → element.
4. **Retrieval chunks:** Small passages optimized for retrieval.
5. **Summaries:** Document-level and chapter-level navigation summaries.
6. **Search indexes:** Dense vectors and keyword indexes.
7. **Concept information:** Extracted terms and relationships, where useful.

### 5.2 Example knowledge record

```json
{
  "document_id": "python_handbook",
  "chapter": "Chapter 3",
  "section": "3.2 Generators",
  "page": 142,
  "content": "A generator is a function...",
  "embedding_id": "embedding_123",
  "parent_section_id": "section_3_2"
}
```

### 5.3 Summaries as navigation aids

During ingestion, Athena can generate:

- An overall document summary.
- Chapter-wise summaries.
- Topic hierarchy.
- Important concepts and definitions.
- Code-example references.
- Relationships between concepts.
- Suggested questions.

These summaries help locate relevant sections, especially for broad questions.

**Critical rule:** Summaries are navigation aids, not authoritative evidence. Final factual answers should be checked against original source passages.

---

## 6. Layer 3 — Advanced Retrieval Engine

This layer should improve evidence recall and precision before the LLM generates an answer.

### 6.1 Hybrid search

Combine semantic vector search with keyword search.

**Vector search** is useful for semantic similarity and alternate wording.

**Keyword search (for example, BM25)** is useful for exact terms, identifiers, class names, function names, and technical expressions.

Proposed flow:

```text
                 User question
                       |
             ┌─────────┴─────────┐
             |                   |
        Vector search       BM25 search
             |                   |
             └─────────┬─────────┘
                       |
                Result fusion
                 (e.g. RRF)
                       |
              Candidate passages
```

Qdrant can support dense and sparse retrieval patterns. PostgreSQL full-text search is also a reasonable initial keyword-search option. Select the implementation based on measured retrieval quality and operational complexity.

### 6.2 Reranking

Initial retrieval should prioritize recall: retrieve enough candidates that useful evidence is unlikely to be missed.

A reranker then evaluates the relevance of each candidate against the actual question.

Illustrative pipeline:

```text
Retrieve 30–50 candidates
          |
          v
Merge vector and keyword results
          |
          v
Cross-encoder reranking
          |
          v
Keep top 5–10 passages
          |
          v
Context assembly
```

The candidate counts are starting points, not fixed requirements. Tune them using the evaluation dataset.

### 6.3 Parent-child retrieval

Use small child passages for precise matching while retaining their larger parent context.

Example:

```text
Chapter: Asynchronous Programming
  |
  └── Section: Event Loop
        |
        └── Subsection: Event Loop Execution
              |
              └── Child passage: Task scheduling explanation
```

The retriever can match the child passage and then fetch the parent section or adjacent passages.

This helps avoid answers based on fragments that lack the surrounding explanation.

### 6.4 Query rewriting and decomposition

A complex question may need several searches.

Example question:

> Compare Django's synchronous request lifecycle with FastAPI's asynchronous request lifecycle.

Possible subqueries:

1. Find Django's request lifecycle.
2. Find FastAPI's request lifecycle.
3. Find the source's explanation of synchronous execution.
4. Find the source's explanation of asynchronous execution.
5. Retrieve relevant comparisons and limitations.

Retrieve evidence for each subquery, identify missing evidence, and synthesize only when sufficient support is available.

### 6.5 Iterative or multi-hop retrieval

Some questions require one retrieval result to inform the next search.

```text
Question
   |
   v
Initial retrieval
   |
   v
Inspect evidence
   |
   v
Identify missing information
   |
   v
Generate targeted follow-up query
   |
   v
Retrieve additional evidence
   |
   v
Synthesize supported answer
```

Set limits on retrieval iterations, time, and token use. Iterative retrieval should not become an uncontrolled agent loop.

---

## 7. Layer 4 — Knowledge Reasoning and Answer Generation

The answer engine should reason over evidence, not merely over the entire document or its own prior knowledge.

### 7.1 Core responsibilities

- Understand the user's question.
- Determine whether it requires focused retrieval, broad synthesis, comparison, or multi-hop reasoning.
- Collect sufficient source evidence.
- Synthesize information across passages.
- Preserve distinctions and qualifications in the source.
- Generate citations tied to original pages or elements.
- Detect unsupported claims.
- Abstain or explain source limitations when evidence is insufficient.

### 7.2 Evidence-first answering

Recommended flow:

```text
Question
   |
   v
Question classification
   |
   v
Retrieval plan
   |
   v
Evidence collection
   |
   v
Evidence sufficiency check
   |
   +---- Insufficient evidence
   |          |
   |          v
   |    Targeted retrieval or abstention
   |
   v
Evidence synthesis
   |
   v
Citation verification
   |
   v
Final answer
```

### 7.3 Citation requirements

Every factual source-grounded claim should have a traceable reference where practical.

A citation should preserve:

- Document ID and title.
- Page number or page range.
- Chapter and section.
- Original source element or passage ID.
- Relevant text span, where supported.

Do not generate page references from chunk order or inferred positions. Use provenance recorded during ingestion.

A citation's existence does not prove that it supports the associated claim. Citation verification must check the actual evidence.

---

## 8. Proposed Athena Technology Mapping

The following technologies are candidates that fit the existing Athena direction. They should be validated against the current implementation before adding dependencies.

| Component | Proposed technology / approach |
|---|---|
| API | FastAPI |
| Validation and schemas | Pydantic |
| PDF extraction | PyMuPDF |
| OCR | OCRmyPDF / Tesseract |
| Metadata and hierarchy | PostgreSQL |
| Original file storage | MinIO or filesystem initially |
| Vector retrieval | Qdrant |
| Keyword retrieval | PostgreSQL full-text search initially |
| Embeddings | Replaceable embedding provider |
| Reranking | Cross-encoder or reranking API |
| Query understanding | LLM through the existing model adapter |
| Orchestration | Existing service layer; LangGraph when justified |
| Evaluation | Custom benchmark and RAGAS |

Do not introduce a framework merely because it is popular. Prefer the simplest implementation that satisfies the requirements and can be evaluated.

---

## 9. Proposed Knowledge Module Structure

This is a suggested future organization, not a requirement to create every file immediately.

```text
backend/app/modules/knowledge/

├── ingestion/
│   ├── document_parser.py
│   ├── pdf_extractor.py
│   ├── ocr_processor.py
│   ├── structure_detector.py
│   ├── chunker.py
│   └── embedding_service.py
│
├── intelligence/
│   ├── document_analyzer.py
│   ├── chapter_summarizer.py
│   ├── topic_extractor.py
│   ├── concept_extractor.py
│   └── document_mapper.py
│
├── retrieval/
│   ├── vector_retriever.py
│   ├── keyword_retriever.py
│   ├── hybrid_retriever.py
│   ├── query_rewriter.py
│   ├── reranker.py
│   ├── context_builder.py
│   └── parent_retriever.py
│
├── reasoning/
│   ├── question_analyzer.py
│   ├── query_decomposer.py
│   ├── evidence_synthesizer.py
│   ├── citation_verifier.py
│   └── answer_generator.py
│
└── services/
    ├── document_service.py
    ├── retrieval_service.py
    └── knowledge_service.py
```

Keep clear boundaries between parsing, indexing, retrieval, and answer generation. Avoid coupling the Book Agent directly to Qdrant or PDF parsing internals.

---

## 10. Separation of Responsibilities in Athena

Three responsibilities should remain distinct.

### 10.1 Knowledge Service

Responsible for:

- Document ingestion and processing.
- Metadata and document hierarchy.
- Index creation and updates.
- Search and retrieval.
- Evidence and provenance delivery.

It should expose reusable operations through a stable service/API boundary.

### 10.2 Book Agent

Responsible for:

- Understanding what the user wants to do with books.
- Choosing the appropriate knowledge operation.
- Asking for clarification when needed.
- Explaining, teaching, summarizing, comparing, and creating study material.
- Presenting source-grounded answers.

The Book Agent should not duplicate the retrieval implementation.

### 10.3 Athena Orchestrator

Responsible for:

- Routing the user's request to the appropriate capability.
- Managing cross-agent workflows.
- Maintaining the overall interaction.
- Coordinating with other Athena agents when necessary.

### 10.4 Example interaction

User:

> Teach me Python generators using my uploaded book.

```text
User
 |
 v
Athena Orchestrator
 |
 v
Book Agent
 |
 v
Knowledge Service
 |
 ├── Find relevant chapters
 ├── Retrieve definitions
 ├── Retrieve examples
 ├── Retrieve related concepts
 └── Verify page references
 |
 v
Book Agent
 |
 v
Structured teaching response
 |
 v
Athena Orchestrator
 |
 v
User
```

This makes the Knowledge Service reusable by future Learning, Research, and other Athena capabilities.

---

## 11. Accuracy and Evaluation Strategy

Do not judge RAG quality by how convincing the answer sounds.

Build a benchmark from real books and documents. Start with approximately 100 questions across several categories, then expand it as the system matures.

### 11.1 Question categories

| Category | Example |
|---|---|
| Fact retrieval | What is a Python generator? |
| Exact retrieval | Find the definition of `yield`. |
| Multi-section reasoning | Explain generators across the book. |
| Comparison | Compare threads and asyncio. |
| Multi-hop reasoning | Connect event loops and coroutines. |
| Summarization | Summarize chapter 5. |
| Table/code understanding | Explain the code example on page 120. |
| Unanswerable question | What does the book say about Kubernetes if it never discusses it? |

Create expected answers and supporting source references. Have humans verify the benchmark before using it to compare system versions.

### 11.2 Metrics

| Metric | Purpose |
|---|---|
| Recall@5 | Measures whether relevant evidence was retrieved in the top five |
| MRR / NDCG | Measures ranking quality |
| Faithfulness | Measures whether answer claims are supported by retrieved evidence |
| Citation accuracy | Measures whether citations support their claims |
| Answer correctness | Measures factual correctness against verified answers |
| Abstention accuracy | Measures whether unsupported questions are handled appropriately |

RAGAS is one possible evaluation framework. It should complement, not replace, human-verified ground truth.

### 11.3 Initial targets

The existing Athena blueprint proposes these starting targets:

- Recall@5: 85%.
- Grounded answers: 90%.
- Correct abstention: 90%.

Treat these as initial engineering targets, not achieved performance or universal guarantees. Define the dataset, scoring rules, and measurement procedure before reporting results.

---

## 12. Incremental Implementation Roadmap

Avoid building the complete system in one iteration. Improve the existing implementation in measurable phases.

### Phase 1 — Reliable baseline RAG

Implement and validate:

- PDF extraction.
- Structural chunking.
- Embedding generation.
- Qdrant indexing.
- Metadata and provenance.
- Page-level citations.
- Basic retrieval and answer evaluation.

**Exit criteria:** The baseline works on representative PDFs, preserves page references, and has a repeatable evaluation set.

### Phase 2 — Better retrieval

Add:

- Hybrid search.
- Query rewriting.
- Result fusion.
- Reranking.
- Parent-child retrieval.

**Exit criteria:** Retrieval metrics improve against the Phase 1 baseline without unacceptable latency or cost increases.

### Phase 3 — Document intelligence

Add:

- Document summaries.
- Chapter summaries.
- Topic extraction.
- Document hierarchy.
- Concept mapping.

**Exit criteria:** Broad questions can navigate to relevant sections, and generated summaries remain traceable to original source material.

### Phase 4 — Advanced reasoning

Add:

- Query decomposition.
- Multi-query retrieval.
- Iterative retrieval.
- Evidence synthesis.
- Citation verification.
- Explicit abstention.

**Exit criteria:** Multi-section and multi-document questions are handled with traceable evidence and controlled retrieval budgets.

### Phase 5 — Book learning experience

Add user-facing workflows:

- Chapter explanations.
- Cross-chapter comparisons.
- Study guides.
- Revision questions.
- Knowledge exploration.
- Source-grounded teaching.

**Exit criteria:** Users can perform meaningful learning workflows without losing the ability to inspect original sources.

---

## 13. Important Engineering Principles

1. **Preserve source provenance:** Every derived element must remain traceable to its original document and location.
2. **Keep original files immutable:** Store the source separately from extracted and generated representations.
3. **Treat summaries as derived data:** Never silently replace source evidence with generated summaries.
4. **Version ingestion:** Track parser, chunking, embedding, and index versions so documents can be reprocessed safely.
5. **Support incremental re-indexing:** Avoid rebuilding every index when one document changes.
6. **Control retrieval loops:** Set iteration, token, latency, and cost limits.
7. **Measure before optimizing:** Compare each retrieval improvement against a fixed benchmark.
8. **Design for failure:** Handle malformed PDFs, scanned pages, extraction errors, missing references, and unsupported questions.
9. **Protect document data:** Apply user-level authorization, tenant isolation where applicable, and safe file-processing practices.
10. **Keep provider adapters replaceable:** Avoid coupling the system to one LLM or embedding vendor.

---

## 14. Final Architectural Recommendation

Athena should not attempt to clone NotebookLM's proprietary internal architecture.

It should build the capabilities that produce reliable document intelligence:

1. Document structure understanding.
2. Multi-method evidence retrieval.
3. Cross-section and cross-document connections.
4. Evidence-grounded reasoning.
5. Verifiable citations.
6. Reliable abstention when sources do not contain an answer.

The existing RAG foundation should be preserved and evolved through incremental improvements.

**Long-term vision:** Athena's Knowledge Service becomes a reusable personal knowledge engine—not merely a PDF chatbot. It can support the Book Agent today and other Athena capabilities in the future.

---

## 15. Further Reading

These resources provide useful background for implementation and evaluation:

- [Microsoft Learn — Retrieval-Augmented Generation (RAG)](https://learn.microsoft.com/en-us/azure/search/retrieval-augmented-generation-overview)
- [Microsoft Learn — Advanced RAG and retrieval concepts](https://learn.microsoft.com/en-us/azure/search/retrieval-augmented-generation-overview)
- [RAGAS Documentation](https://docs.ragas.io/)
- [Qdrant Documentation](https://qdrant.tech/documentation/)
- [PyMuPDF Documentation](https://pymupdf.readthedocs.io/)
- [OCRmyPDF Documentation](https://ocrmypdf.readthedocs.io/)

*This document is an architectural proposal. Validate technology choices, licensing, performance, and compatibility against Athena's current codebase before implementation.*
