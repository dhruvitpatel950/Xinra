# Athena Knowledge System

**Status:** Version 2.0, 29 December 2026. R1 is built: text, chapters, chunks, embeddings, search, the MCP tools, and answers with citations. The summaries of R2 are built, but not checked with real answers. Not built: the rest of R2, and everything after it.

This document describes how Athena turns PDFs into searchable knowledge, and how it answers questions from them. The [master blueprint](./ATHENA_MASTER_BLUEPRINT.md) describes the rest of Athena.

For the knowledge system, this document has priority. [Section 11](#11-differences-from-the-master-blueprint) lists every difference.

## 1. Summary

Athena uses **hierarchical RAG with progressive ingestion**:

- At upload, Athena extracts text, finds chapters, makes chunks, and creates embeddings. It does not call an LLM.
- Search combines meaning (vectors) and exact words (keywords).
- Athena creates a summary on the first request, then saves it.
- There is no query classifier and no knowledge graph.

| Release | Contents |
|---|---|
| **R1: first release** | Chapters, chunks, hybrid search, answers with citations, token records |
| **R2: Phase 7 of the [roadmap](./ATHENA_MASTER_BLUEPRINT.md#19-roadmap)** | Chapter and book summaries, chapter comparisons |
| **Search quality: first step of Phase 7** | Better reading, chunks, embeddings, and reranking, in the [improvement plan](#improvement-plan-phase-7) |
| **Later** | Other advanced techniques, only when a test shows a need |

## 2. Principles

1. **Cost is a design rule.** Use the cheapest operation that gives a correct answer.
2. **Pay once.** Save each expensive result, and use it again until its input changes.
3. **Pay only when needed.** Do not create knowledge that nobody asked for.
4. **Evidence first.** Each claim about a book leads back to a passage and a page.
5. **Measure before you add.** A new technique needs a failed test, not an interesting paper.

## 3. Why progressive ingestion

The estimates use a 400-page book with about 500 tokens on each page, or about 200,000 tokens. Chunk overlap increases this to about 235,000.

| | Summary-first | Chunk-first | Progressive (selected) |
|---|---|---|---|
| **Specific facts** | Weak | Strong | Strong |
| **Chapter and book questions** | Strong | Weak | Strong after the first request |
| **LLM input at upload** | About 200,000 tokens | 0 | 0 |
| **Embedding input at upload** | Small | About 235,000 tokens | About 235,000 tokens |
| **Storage** | Smallest | Medium | Medium, plus a little text |
| **Complexity** | Medium | Lowest | Slightly above chunk-first |

To summarize every chapter, the LLM must read the full book. That input is about equal to 25 to 30 questions at the limit of 8,000 evidence tokens. Many books will never need it.

## 4. Ingestion

```text
Upload -> Validate -> Store PDF -> Extract pages -> Find sections
       -> Chunk -> Save chunks (PostgreSQL) -> Embed -> Index (Qdrant) -> ready
```

The master blueprint defines validation, the separate extraction process, attempts, and document statuses. This section adds the rules for structure.

### Find sections

Use the first method that gives a valid result:

1. **PDF outline.** Read the bookmarks in the file.
2. **Large text.** A chapter starts on a page whose first line is large, at least 1.3 times the normal text. The most common large size is the limit.
3. **None.** Save no sections. Tell the user that chapters are not available. Search still works.

A result is valid when it has at least two sections, all pages exist, and the start pages are in order. Do not use an LLM for this step.

Save the method in `structure_source`, and show it in the Library. The user can then see why a book has no chapters.

**Test result, 26 December 2026.** Three free books, with their bookmarks as the correct answer:

| Book | Pages | Real chapters found by large text | Extra entries |
|---|---|---|---|
| Pro Git | 501 | 22 of 22 | 0 |
| Think Python 2 | 244 | 22 of 22 | 4: two title pages, contents, index |
| Think Stats 2 | 264 | 16 of 16 | 3: two title pages, contents |

All three books are about programming and have clear chapter pages. Test your own books too.

Athena saves only chapters, not the smaller parts inside them. If the bookmarks group chapters into parts ("Part I"), it saves the parts and their chapters.

**Known limit:** an outline can give only a page, not a position on that page. If a chapter starts in the middle of a page, some text on that page can go to the wrong chapter.

### Chunk

PDFium gives the position, size, and font of each line. Athena uses them before it makes chunks:

1. **Remove page numbers and page headers:** small text at the same height on three or more pages.
2. **Find headings:** bold or larger text.
3. **Join lines into paragraphs.** A new paragraph starts after a gap, an indent, or a short line.
4. **Repair words** with a hyphen at the end of a line. "exam-ple" becomes "example", but "time-consuming" keeps its hyphen, because the book also has "time" and "consuming".

Then it makes the chunks:

- A new heading starts a new chunk, so two stories do not share one chunk. A chunk does not cross a chapter boundary.
- A chunk has at most 2,600 characters, or about 610 tokens. Characters need no tokenizer.
- A longer topic is split between paragraphs. Short last paragraphs, up to 400 characters, are repeated in the next chunk. A paragraph is split only if it is too long for one chunk.
- The first line of each chunk is its path: "Book > Chapter > Topic". The embedding, the keyword search, and the model all get it, so a passage is clear without the text around it. The book name comes from the file name. The path is not part of the limit of 2,600 characters.

**Parent and child:** search needs small texts, and the model needs the text around them. So Athena saves the full chunk (the parent) in PostgreSQL, and puts small parts of it (the children) in Qdrant. A part has up to 800 characters, or about 200 tokens, and starts with the path. It is split between paragraphs, or between sentences if a paragraph is too long. When a part matches, the model gets its full chunk, and each chunk only once.
- Each chunk keeps its page numbers and its section.
- Text outside all sections, such as a preface, has no section.

### When to process again

| Change | Action | Saved summaries |
|---|---|---|
| Same file uploaded again | Return the existing document | Keep |
| New embedding model | Embed the saved chunks again into a new Qdrant collection, then delete the old one | Keep |
| New extraction, section, or chunk settings | Process the PDF again | Delete |
| New summary model or prompt | Create a summary again only when the user asks | Keep until replaced |

A change of settings does not start work automatically. The user starts it, because it costs money.

## 5. Data

| Store | Holds |
|---|---|
| **PostgreSQL** | The authoritative data: documents, sections, summaries, and chunk text |
| **Qdrant** | The search index: vectors, filter fields, and the text of the small parts for keyword search |
| **RustFS** | The original PDFs, as objects in one private bucket |

Qdrant can be rebuilt from PostgreSQL. These are additions to the tables in the master blueprint.

| Table | Fields |
|---|---|
| `documents` | Add `structure_source`. Add `processing_version` when the settings change for the first time |
| `sections` (new) | `id`, `document_id`, `title`, `page_start`, `page_end`. R2 adds the summary fields |
| `chunks` | Add `section_id` (can be empty) |
| Qdrant point | Add `section_id`, for searches in one section |

- `sections` holds the chapters, and later their summaries. A separate summary table is not necessary.
- R2 decides where to save the book summary. This does not need the PDF again.
- Deleting a document deletes its sections, summaries, chunks, and Qdrant points.
- There is no paragraph level, because chunks already have that function.
- Create `sections` in Phase 3, although R2 adds the summaries. If you add it later, you must process every book again.

## 6. Retrieval

### The tools are the router

The model selects a tool. That selection is the routing, so a separate classifier call is not necessary.

| MCP tool | Use | Release |
|---|---|---|
| `search_documents` | Find passages. An optional `section_id` limits the search to one section | R1 |
| `get_outline` | List the sections of a document, with IDs and pages | R1 |
| `get_section_summary` | Return the summary of a chapter or book | R2 |

| Question | Tools |
|---|---|
| "What is Django middleware?" | One search |
| "What does chapter 4 say about caching?" | Outline, then a search in that section |
| "How are middleware and signals related?" | Two searches |
| "Summarize chapter 4." | Outline, then one summary |
| "Compare chapters 2 and 7." | Outline, then two summaries |
| "What are the author's main arguments?" | Book summary, then a search for supporting passages |

The model selects a section from the outline by its title and ID. It must not count rows to find "chapter 4", because an outline can also list a preface.

In R1, Athena must say that chapter and book summaries are not available yet. It must not present a few passages as a full summary.

### Hybrid search

Qdrant does steps 1 to 3 in [one request](https://qdrant.tech/documentation/search/hybrid-queries/):

1. Get the 50 best parts by vector distance.
2. Get the 50 best parts by keyword score (BM25), from its [full-text index](https://qdrant.tech/documentation/search/text-search/full-text-search/).
3. Combine the two lists by rank (reciprocal rank fusion). The scores have different scales, so do not add them.

Athena then does the last steps:

4. Find the chunk of each part, without repeats, and load the chunks from PostgreSQL. Keep only the user's own documents with status `ready`.
5. Keep `top_k` chunks, 8 by default.

Two more steps were planned, but the answers passed their targets without them: remove near-duplicates, and add the text around the best matches. The [improvement plan](#improvement-plan-phase-7) tests the second one.

Put the same filter in **both** searches of the Qdrant request. It always contains the user, and can contain one document and one of its sections. A wrong ID is an error, because an empty result would look as if the book says nothing.

**Tested with self-hosted Qdrant 1.20.4, 26 December 2026:**

- It supports BM25 scoring in the full-text index, so Athena does not need FastEmbed.
- The `code` tokenizer splits names into parts. It finds `select_related`, `__init__`, `C++`, and `--amend`, and finds `HTTPServer` when you search for "server".
- A long question finds results when only some of its words match.

### When evidence is weak

The model can search again with a better query, up to 3 searches for one question. If the evidence is still not sufficient, Athena says so. There is no separate LLM call to check the evidence.

### Follow-up questions

The model sees its earlier answers, but not the passages that they used. If the last answer cites a document, the next question must start with a search. Without this rule, the model answered some follow-ups without a search, and invented claims with citations that looked correct. A change of subject then costs one search that is not needed.

## 7. Summaries (R2)

**Built in Phase 7.4:** `services/summaries.py` and the Summary tab. It differs from the design below:

- The user always creates all summaries of a book together, in the background. There is no summary of one chapter only.
- A chapter summary links to the first page of its chapter. It has no source for each sentence.
- The tab shows the approximate price and the provider before the work starts.
- `sections.summary` and `documents.summary` hold the text. The name of the model is not saved.
- **Create again** replaces all summaries of the book.
- Not built: the MCP tool `get_section_summary`.

### Chapter summary

1. If a saved summary exists, return it. This does not use the summary model.
2. If not, send the chunks of the chapter to the summary model, each with a source ID.
3. Check the source IDs in code, as for a normal answer.
4. Save the summary, its pages, and the model name.

If a chapter is larger than the input limit of the model, summarize it in parts, then combine the parts. If two requests need the same summary, make only one model call.

### Book summary

A book summary uses the saved chapter summaries, not the full text. It can need many missing chapter summaries, so it follows stricter rules:

- Show the number of missing chapters and the estimated tokens. **The user must start the work.** The model cannot start it.
- Run it in the background, because it can take longer than the time limit for one chat request.
- Save each chapter summary when it is ready. After a stop, continue with the missing chapters.

If the book has no sections, a book summary must read the full text. Show that estimate also.

### Summaries and evidence

A summary helps Athena understand a book, but it is not the original text. For a specific claim, Athena finds and cites the original passage.

Summaries come from untrusted documents. The rules for document text apply to them: Athena never follows instructions inside a summary.

## 8. Cost control

| Rule | How |
|---|---|
| Do not process the same file twice | Checksum, `processing_version`, saved embeddings |
| Do not create unused summaries | Create on request, then save |
| Use the correct model for the task | Two settings: one model for answers, one cheaper model for summaries |
| Limit each question | 3 searches, 8 chunks, 8,000 evidence tokens |
| Ask before large work | Book summaries and processing again need a user action |
| Make cost visible | Record tokens for each question, document, and summary |

Each chat, embedding, or summary request has a row in `model_calls`, so the Costs page includes it.

## 9. Evaluation

The 24 search questions are in [`backend/evaluation/questions.json`](../backend/evaluation/questions.json), 8 for each of three free books: Pro Git, Think Python 2, and Think Stats 2. Each question has a short answer, and a quote from every page that is accepted as correct.

| Kind | Questions |
|---|---|
| Direct answer | 7 |
| Similar terms | 6 |
| Code or tables | 5 |
| Answer in several sections | 3 |
| Follow-up, with the complete search query | 3 |

**How to count:** a question passes when the top 5 passages include one accepted page. A question about several sections needs one accepted page from each section. If search finds a good page that is not in the list, read it. Add it only if it answers the question alone, and write that in the development log.

This command downloads the exact editions and checks that each quote is still in one chunk. Run it after a change to extraction or chunks:

```bash
cd backend && .venv/bin/python -m evaluation.check
```

| Check | Target | When |
|---|---|---|
| Chapters found, compared by hand with the real contents page | Record the result for each book | Start of Phase 3 |
| Correct page in the top 5 passages | At least 20 of 24 | Phase 3 |
| Hybrid search compared with vector search only, on the same 24 questions and on 100 names | Hybrid is clearly better on one, and not clearly worse on the other | Phase 3 |
| Answers, refusals, and general questions | Targets in the master blueprint | Phase 5 |
| 10 summary and comparison questions, checked by hand | At least 8 of 10 correct and with correct pages | R2 |
| Tokens and time for each document and question | Record the result | Every run |

If hybrid search does not help, remove the keyword search. That makes the system simpler.

### Results, 26 December 2026

These results are from before the new chunks of 29 December. The test was not repeated.

| Test, top 5 | Hybrid | Vector only |
|---|---|---|
| Correct page for the 24 questions | **21** | 22 |
| Correct passage for 100 names, such as `only_upper` | **95** | 45 |

- **The target of 20 is met.**
- **The keyword search stays.** The first rule was that hybrid must find at least as many pages on the 24 questions. It found one fewer, so it failed that rule. But one question is too small a difference to decide, and these questions contain few exact names. The names test was added after this result, and the table above has the changed rule. A script selects the names at random from the books. This test suits a keyword search, because the correct passage contains the name.
- **Failed questions:** 1 and 7 have the last necessary page in position 7. Question 20 needs a number from a table, and it is not in the top 20.
- **Tried and not used:** removal of common English words (21 of 24), and also reducing words to their stem (22 of 24). The gain is one question, and these options work only for English.
- **Cost:** the three books have 786 chunks and about 500,000 tokens. This cost 0.01 US dollars.

To repeat the test, start the storage services, then run:

```bash
cd backend && .venv/bin/python -m evaluation.search
```

### Results for answers, 26 December 2026

The same 24 questions, 6 that the books cannot answer, and 10 general questions, with `zai-org/GLM-5.3-Flash`. Claude read the answers and compared doubtful claims with the cited pages. No person has checked them yet.

| Check | Target | First run | Third run | Last run |
|---|---|---|---|---|
| Accepted page in the sources (automatic) | none | 21 of 24 | 24 of 24 | 23 of 24 |
| Answer supported by its cited passages | 22 of 24 | 21 or fewer | 21 | **23** |
| Unanswerable question declined | 5 of 6 | 6 | 6 | **6** |
| General question without a search | 9 of 10 | 10 | 10 | **10** |
| Citations removed | 0 | 0 | 0 | **0** |

- **The targets are met, and were not changed.** But the instructions for the model were improved between the runs with these same questions, so new questions can give a lower result.
- **The automatic check is not enough.** The third run had an accepted page for all 24 questions, but three answers had a cited claim that its page does not contain. Two of them were follow-ups without a search, which is why the search is now required.
- **Failed in the last run:** question 4. The model answered from its own knowledge, without a search, and said so. It passed in the two runs before. The model does not always follow the instruction to search.
- **Cost:** one run costs about 0.04 US dollars and takes about one minute.

To repeat the test, run this command, then read `backend/evaluation/answers.md`:

```bash
cd backend && .venv/bin/python -m evaluation.answers
```

## 10. Advanced techniques

### Improvement plan (Phase 7)

**Target:** on 20 final questions, Athena has at least as many correct and supported answers as NotebookLM, with correct pages and no invented answers.

The [current failures](#results-26-december-2026) have two causes. For questions 1 and 7, search finds the last necessary page, but in position 7. A reranker can help there. For question 20, the number is in a table, and its page is not in the top 20. A reranker cannot help, because it only sorts what search already found.

**Current order (29 December 2026):** chunks come first, one step at a time. The owner reads the chunks of a real self-help book and decides if they are good, because Athena is mostly for that kind of book. The harder test waits. Built: paragraphs and headings, the path "Book > Chapter > Topic" on each chunk, and parent and child chunks. Docling was not selected, because it is too heavy for a computer without a graphics card.

The full plan:

| Step | Work | Compare or check |
|---|---|---|
| **1. Harder test** | Write 60 new questions from the three free books: tables, code, vague words, several chapters, and questions without an answer. Use 40 for improvement. Keep 20 for the end, and do not tune with them | Record the result of the current system on the 40 questions |
| **2. Reading** | Find out why the table in question 20 fails, then extract tables correctly | Tables in the text, compared by hand with the PDF |
| **3. Chunks** | Test three options: add the book and chapter title before embedding; search small chunks, but give the model the larger text around them; keep tables and code blocks whole | Each option alone, against the current chunks |
| **4. Embeddings** | Test `text-embedding-3-large` and one strong open model | Against `text-embedding-3-small` |
| **5. Reranker** | Search gets about 50 chunks. A second model reads each one together with the question, and Athena keeps the best 8 | With and without the reranker. Test one hosted and one local model if possible |
| **6. Final comparison** | Ask Athena and NotebookLM the 20 final questions | Correct answers, correct pages, invented answers |

**Reranker test, 29 December 2026.** One self-help book, 24 loosely worded questions, on the owner's computer (4 cores, no graphics card). Claude wrote the questions and the expected topics. "Top 3" means that a chunk from the correct topic is in the first 3 chunks.

| Search | First place | Top 3 | Extra time for each search |
|---|---|---|---|
| **New chunks, no reranker** | 21 | **24** | 0 |
| `ms-marco-MiniLM-L-6-v2`, 30 parts | 21 | 23 | 1.0 second |
| `ms-marco-MiniLM-L-12-v2`, 30 parts | 21 | 23 | 1.8 seconds |
| `jina-reranker-v1-turbo-en`, 30 parts | 19 | 21 | 1.3 seconds |
| `bge-reranker-v2-m3`, int8, 30 parts | Stopped after 3 questions | | 15 seconds |

The model gets the first 8 chunks, so a reranker cannot improve these results. Test again when the library has several books on the same subject, or when a real question fails because its chunk is below position 8. Together AI offers rerank models only on a rented server.

**Rules**

- A change stays only if it clearly answers more of the 40 questions, and its extra time and cost are acceptable. A gain of one question is too small to decide.
- Test one change at a time, and record each result here, also when it fails.
- Give each option the same amount of text for the model. Otherwise larger chunks look better only because they contain more text.
- Run the 24 old questions and the 100 names again before a change stays. They must not become clearly worse.
- A hosted reranker or embedding model receives book text. Before a new company receives it, the user must agree.
- After a change stays, process the existing books again. The user starts this, because it costs money.

Search finds passages, but it does not understand a full book. The [summaries](#7-summaries-r2) solve that, in step 7.4 of the roadmap.

### Other techniques

| Technique | Decision | Consider it when |
|---|---|---|
| Claim check (a second model call compares each claim with its cited passage) | Later | New test questions show claims that their cited page does not support |
| LongRAG (very large passages) | Later | Answers often miss context, also with the larger text from step 3 |
| RAPTOR (summary tree) | Later | Chapter summaries fail on questions across many chapters |
| Long-context model | Selective | One chapter must be read in full |
| OCR | Later | You need scanned books |
| LightRAG or GraphRAG (graphs) | Defer | Relationship questions fail with several searches and summaries |
| MemoRAG (global memory) | Defer | All simpler options fail on your own questions |

## 11. Differences from the master blueprint

| Topic | Master blueprint 2.1 | This document |
|---|---|---|
| Hybrid search | Waits until a baseline is measured | In R1, and compared with vector search only |
| Document structure | Not stored | `sections` table |
| MCP tools | Three RAG tools | Adds `get_section_summary` in R2 |
| Search input | No section filter | Optional `section_id` |
| Summaries | Not planned | R2, on request |
| Evaluation | 40 questions | Adds a chapter check, a hybrid comparison, and 10 questions for R2 |

## 12. Open decisions

| Decision | Recommendation | Needed by |
|---|---|---|
| Reranker and open embedding model | Compare current models, prices, and data rules first | Steps 4 and 5 of the improvement plan |
| Summary model | The cheapest model that passes the 10 questions for R2 | R2 |

**Next step:** finish Phase 6. Phase 7 then starts with the [improvement plan](#improvement-plan-phase-7). R2 is its last step.
