# Xinra development log

What was built, why, what failed, and what is still unverified. Xinra was called Athena until 29 December 2026, and older entries keep that name. Git shows the code changes, and the [blueprint](XINRA_MASTER_BLUEPRINT.md) holds the plan.

**Rules:** add an entry after each finished piece of work, newest first. Keep it short. Leave out a line that has nothing to say. This repository is public, so never write keys, passwords, or private details here.

---

## 2026-12-30: Xinra first, and the Agents page again

- **Why:** the user saw that Xinra looked like a book app. The sidebar had a row and an owl for Books, the page around it became brown, the start page had a large book card, and the message box asked which book to search.
- **Built:** the page **Agents** at `/agents`, with one row in the sidebar and one place in the bar of a phone. It lists Books, and the planned agents of the roadmap as "not built yet".
- **Changed:** the sidebar is always steel blue. Only the page of an agent has the color of its owl. The book owl is no longer in the sidebar.
- **Changed:** the start page has small cards of the same size: your last chat, your book, and your last note.
- **Removed:** the choice of one book under the message box. The page of the book has the same chat. Old chats about one book still work.
- **Decided:** no agent is the main one. This is now a rule in the blueprint. It replaces the decision of the same day to remove the Agents page.
- **Tested:** the backend and frontend tests, and the three Chrome checks, in light and dark, also at 390 and 320 px.
- **Not verified:** Firefox, Safari, a real phone, and the real model.

## 2026-12-30: A reader, and a start page that knows you

- **Why:** the user felt that something was missing. A look at the running app showed three reasons: the start page knew nothing about the user, the book page looked like two apps, and small things were not finished.
- **Built, reader:** Xinra shows the PDF itself, in its own colors. It opens the book where you stopped, marks the passage of a source, searches in the full book, and lists the chapters. Select text to ask about it, or to add a note with its page.
- **Built, start page:** a new chat shows the book to continue, your last chat, and your last note.
- **Built, chat:** an answer continues when you leave the chat. If you come back early, you see it live. **Stop** still stops it.
- **Built:** the browser keeps a note that is not saved. A new note gets the page that you read.
- **Built:** the title and the author come from the PDF, if they are saved in it. Xinra never replaces a title that the user wrote. This is only for new uploads.
- **Changed:** the sources of one chapter share one line. The text about the AI provider is only in Settings. Old chats get a name when you open them. Xinra knows the date.
- **Repaired:** a chat opened 48 px above its end. The title bar appeared after the messages, and made the chat smaller.
- **Decided:** a page that a source opens does not replace your place in the book, until you turn the page.
- **Decided:** a passage can start on a later page than its source says, so the reader looks for the text on the next three pages.
- **New package:** `pdfjs-dist` 6.5.438 (Apache-2.0), for the reader. The browser loads it only on a book page.
- **Changed:** the database has two new columns, `documents.current_page` and `documents.read_at`. The MCP tool `list_documents` also returns `current_page`.
- **Tested:** the backend and frontend tests, and Chrome with the real server, a book of 300 pages, and a fake model, in light and dark, also at 390 and 320 px.
- **Not verified:** Firefox, Safari, a real phone, the real model, and scanned or very large PDFs.
- **Known limits:** a running answer is known only in one process. The mark covers the full passage that the model received, not only the cited sentence.

## 2026-12-30: New sidebar, colors, and a place for the owl

- **Why:** the sidebar had several ways to do the same thing, and the owl looked like a sticker on a grey page. The user chose the new design from a clickable mock-up.
- **Built:** a short sidebar: Books, pinned chats, seven recent chats with **All chats** below them, and the name of the user. Search and new chat are icons.
- **Built:** Settings as grouped lists, with light, dark, or automatic, the models, what leaves the computer, and log out. **Costs** is now **Usage**, inside Settings, at `/usage`.
- **Built:** colors from the owls. Xinra is steel blue, and Books is bronze. The owl sits on the message box, and "Thinking" stands next to it.
- **Built:** a phone has a bar at the bottom, and the chats open from the left.
- **Removed:** the Agents page and its address, one day after it was built. One agent does not need a list. Its text is now under the shelf. The address `/dashboard` is also gone.
- **Repaired:** a very fast answer could grow faster than the page followed it, so the end stayed hidden.
- **Tested:** the backend and frontend tests, and Chrome with the real server and a fake model, in light and dark, also at 390 and 320 px.
- **Not verified:** Firefox, Safari, and a real phone.

## 2026-12-29: Covers, chat names, and three repairs

- **Why:** a look at the running app with real data, in the browser of the user.
- **Repaired:** the page of a book could scroll away into an empty area. The hidden headings of a chat are absolute, so they made the page around the chat longer. The scroll area of the chat is now `relative`.
- **Repaired:** the last source of an answer could stay under the message box.
- **Changed:** the sources stand under the name of their book, which appears once. They keep their numbers.
- **Changed:** a book opens with its full first page visible. A source or a chapter still opens in full width, to read it.
- **Built:** the shelf shows covers. Xinra draws the first page in a separate process, and keeps the image with the PDF. A book without a PDF gets a plain cover with its title.
- **Built:** Xinra names a chat by its subject after the answer. A greeting is not a subject, so Xinra tries again after the next answer, up to three questions. It never replaces a name that the user wrote.
- **Decided:** no image library. The PNG file needs only `zlib` and a few lines.
- **Tested:** the backend and frontend tests, and Chrome with the real server and a fake model, also at phone width.
- **Not verified:** the chat names of the real model, Firefox, Safari, and a real phone.
- **Known limit:** old chats keep their names, unless you continue a short one.

## 2026-12-29: The Agents page

- **Why:** the plan put this page after the researcher. The user wants the base settled first: the agents, the Books workspace, and the chat.
- **Built:** an **Agents** page with the book agent: what it can do, what it cannot do, and a button to its workspace.
- **Changed:** **Library** is now **Books** and stands under **Agents** in the sidebar. The address is still `/library`, so old links work.
- **Built:** the book agent has a bronze owl, on the Agents page and in the chat of a book. Xinra keeps the steel owl.
- **Decided:** the page shows only agents that exist, so there is no card for the researcher yet.
- **Tested:** the backend and frontend tests, and Chrome with the real server and a fake model, also at phone width.
- **Not verified:** Firefox, Safari, and a real phone.

## 2026-12-29: Ten questions to the book agent

- **Tested:** ten questions about one real book of 118 pages, two times, in the running app with the real model. The types: simple facts, a date in a long timeline, numbers, vague words, causes, two linked stories, a follow-up, stories from several chapters, a mistake in the book, and something that the book does not contain. Claude wrote the questions and the expected answers from the text before the test, and also marked the answers.
- **Result:** all ten correct in both runs, with the correct pages and no invented facts. Where the book has a wrong year, Xinra gave the year of the book and said that it is wrong.
- **Small faults:** one answer said that it searched the book "thoroughly" after two searches, and cited two passages that do not matter. A few words in long answers are not exactly on the cited page.
- **Speed and cost:** most answers started after 2 to 4 seconds. One took 18 seconds. Both runs together cost 0.02 US dollars.
- **Not verified:** a comparison with NotebookLM, a library with many books, and marking by a person.

## 2026-12-29: Notes for FastAPI MCP and Pydantic AI

- **Built:** two learning notes in `docs/notes/`: `fastapi-mcp.md` and `pydantic-ai.md`.
- **Corrected:** the MCP notes still said that no other program can reach the tools. Since `/mcp`, that is wrong.
- **Found:** the installed FastMCP refuses FastAPI's `Depends` in a tool. The FastAPI docs still warn that the model can see it.
- **Tested:** all `python` examples in both notes, with test models, and all links.
- **Not verified:** the examples marked with **Not run**. They need a real model or a running server.

## 2026-12-29: A complete chat screen

- **Why:** a comparison with ChatGPT, Claude, Perplexity, and NotebookLM. Xinra could answer, but you could not easily find, use, or check an answer.
- **Built, sidebar:** a **New chat** button with text, search in titles and messages, groups by date, pin, rename, a book icon on chats about one book, and a small sidebar.
- **Built, chat:** the title at the top, copy for answers and code, answer again, edit of the last question, a button to the latest message, a choice of one book, and colors in code.
- **Built, trust:** point at a citation to read the passage behind it. On a phone, tap it.
- **Built:** a read-only Settings page with the models and what leaves the computer. It never shows a key.
- **Decided:** a source saves the ID of its passage, not the text. So the text goes away when you delete the book. Old answers show no passage.
- **Decided:** you can edit only the last question. To edit an earlier one would delete all messages after it.
- **Decided:** the book of a chat cannot change after the first message. This was already a rule of the server.
- **Decided:** no model picker, voice, sharing, projects, or folders. One user with one model does not need them.
- **Changed:** the database has a new column, `conversations.pinned`. The MCP tool `search_documents` also returns `chunk_id`.
- **New package:** `rehype-highlight` 7.0.2, for the colors in code.
- **Tested:** the backend and frontend tests, and Chrome with the real server, database, and search. Only the model and the embeddings were fake.
- **Not verified:** Firefox, Safari, a real phone, and the real model.
- **Known limit:** the search reads all messages. Add a text index when it gets slow.

## 2026-12-29: Light and dark button, bigger owls

- **Built:** a button for light or dark mode, next to **Log out**. The browser remembers the choice.
- **Decided:** if the user goes back to the theme of the system, Xinra follows the system again. So two states are enough.
- **Failed, then fixed:** the button changed the owl but not the page. The build replaces `light-dark()` with a rule that reads only the system setting. The choice is now an attribute on the page, and rules in `index.css` read it.
- **Changed:** the owl is 112 px on the empty chat page, 56 px in a chat (36 px on a phone), 80 px on the login page, and 28 px in the sidebar.
- **Tested:** the frontend tests, and Chrome: both themes, a reload, a change of the system setting, the login page, and phone size.

## 2026-12-29: The living owl in the chat

- **Built:** the steel owl is alive in the chat. It looks at the pointer, looks down at the message box while the user types, thinks while Xinra answers, and is happy for a moment after a complete answer. One owl sits to the left of the newest answer, and stays in view next to a long one.
- **Decided:** the owl only decorates. The text still says what Xinra does, also for screen readers.
- **Decided:** code draws the owl on a canvas, without a new package. It rests when nothing changes, to save power.
- **Decided:** if the system asks for less motion, the owl does not move or blink. Its face still changes with its mood.
- **Tested:** the frontend tests, and Chrome with a fake model: each mood, a stopped answer, dark mode, less motion, and phone size.
- **Not verified:** Firefox, Safari, and a real phone.
- **Open:** one owl for each agent.

## 2026-12-29: The steel owl is the new logo

- **Built:** a new logo, an owl cut like a crystal, in blue-grey steel. It is on the login page, in the sidebar, on the empty chat page, and in the browser tab. All versions are in `docs/brand/`.
- **Decided:** the owl may have color. The rest of the app stays neutral.
- **Decided:** at 32 px or less, a simpler drawing with bigger eyes replaces the full owl.
- **Decided:** plain image files replace the `Mark` component. The old Athena images stay in `docs/brand/`.
- **Rejected on the way:** letter marks with an X, flat black owls, half-closed eyes (they look angry), and images from an AI image tool.
- **Not verified:** a trademark search. Owls made of triangles are a common style.

## 2026-12-29: Athena is now Xinra

- **Changed:** the name in the web app, the assistant's instructions, the error messages, the API title, the MCP display name, the backup file name, and the active documents. The blueprint and this log have new file names. The GitHub repository is now `Xinra`, and GitHub redirects the old address.
- **Decided:** the database user, the storage login, and the login cookie stay `athena`. A new cookie name would log everyone out.
- **Changed later:** the Docker project is now `xinra`, and the service is `app`. The data moved with a backup and a restore into new volumes. The old volumes were not changed.
- **Decided:** old migrations, older log entries, and the three merged idea files keep the old name, because they are history.
- **Verified:** the first real backup and restore. The number of rows in each table, the PDF, and the search index are the same.
- **Tested:** all backend and frontend tests, all links in the documents, and each page in Chrome.
- **Open:** the owl logo stays until a new one is approved. The old images in `docs/brand/` still belong to Athena. The domain is not set up.

## 2026-12-29: Summary for each book (Phase 7.4)

- **Built:** a Summary tab with a compact summary of the book and a few lines for each chapter. Each chapter links to its page.
- **Decided:** only the user can start it, because it sends the full text of the book to the AI provider. The tab names the provider and the approximate price first.
- **Decided:** Athena saves each chapter when it is ready. After an error or a restart, it continues with the missing ones, so nothing is paid twice.
- **Decided:** the summary of the book uses the chapter summaries, not the full text again. Pages without content, such as a list of contents, get no summary.
- **Failed, then prevented:** the cost wrapper of the chat did not count requests without streaming. Now it counts both kinds.
- **Tested:** all backend and frontend tests, the database upgrade and downgrade, and Chrome with a fake model: price, progress, an error in the middle, continue, refresh, and phone size.
- **Verified after the restart:** one real book with GLM. 17 requests took 19 seconds and cost $0.008. The facts that were checked are in the book.
- **Changed after the first real summary:** a chapter summary now has at most 60 words: the main idea, two or three examples, and how to use it.
- **Verified with GLM:** the shorter chapter summaries have 64 to 96 words, a little over the limit of 60, and three clear parts. Creating them again cost $0.008.
- **Not verified:** the 10 summary questions, and other books.
- **Added later:** a **Create again** button. It asks first, then deletes the old summary and creates a new one.
- **Known limits:** the sentences of a summary have no source of their own. If **Create again** stops in the middle, the old summary is already gone.

## 2026-12-29: Pydantic AI runs the chat (Phase 7)

- **Built:** a Pydantic AI agent replaces the hand-written loop between the model and the tools. The limits, the citation checks, the costs, and the events for the web page stay the same.
- **Decided:** Athena still gives the tools to the agent itself. So the model can never choose the user, or the book in a book chat.
- **Decided:** the fake model of the tests now works at the HTTP level. The tests run the real Pydantic AI and OpenAI code.
- **Failed, then fixed:** Pydantic AI did not send GLM's encrypted reasoning back with the tool results, because it does not know that Together AI supports it.
- **Failed, then fixed:** tool arguments that are a JSON list stopped the answer. Now the model gets an error and can try again.
- **Learned:** in a terminal, Pydantic AI shows a banner and asks the internet for new versions. Athena turns this off.
- **Changed:** if the model refuses to answer, its reason is now shown as an error, not as an answer.
- **Tested:** the requests of the old and the new code compared for both providers, all backend and frontend tests, the Docker image, and Chrome with a fake model.
- **Verified after the restart:** one real plain answer from GLM, with its cost saved.
- **Verified later:** one real book chat with GLM. It searched once, cited four passages, and cost $0.001.
- **Not verified:** any real OpenAI answer.
- **Known limit:** the image is about 60 MB larger.

## 2026-12-29: Notes for each book (Phase 7.3)

- **Built:** a Notes tab beside the PDF. You can write, edit, and delete notes, with an optional page number that opens the page. Notes are in the order of the pages.
- **Decided:** a book without a PDF can have notes too, for paper books.
- **Decided:** Athena does not search notes, and they never go to an AI provider.
- **Tested:** all backend and frontend tests, the database upgrade and downgrade, two users, and Chrome, also at phone size.
- **Known limit:** a note that is not saved is lost when you leave the book page.

## 2026-12-29: Bookshelf and book page (Phase 7.2)

- **Built:** each book is in Wishlist, Ongoing, or Read. A wishlist book needs no PDF. The page of a book has its PDF, its chapters, and a chat that searches only this book. A click on a source opens its page, also from the main chat.
- **Decided:** a book is a row in `documents`, not a new table. One ID works for the shelf, the search, the sources, and the chat.
- **Decided:** Athena sets the book in each tool call of a book chat, and always searches first. The model cannot choose another book.
- **Decided:** the browser shows the PDF, so there is no new dependency.
- **Decided:** deleting a book deletes its chats. Without the book, they would search all books.
- **Tested:** all backend and frontend tests, the database upgrade and downgrade with old data, and Chrome with a fake model: shelf, upload, chat, sources, refresh, Back, delete, phone size, and dark mode.
- **Not verified:** real answers in a book chat, and the PDF view in Firefox, Safari, and on real phones.
- **Known limits:** a renamed book keeps its old title in the search text. Leaving a book page stops an answer that is still being written.

## 2026-12-29: Other AI apps can use Athena's tools (`/mcp`)

- **Built:** `app.mcp()` of FastAPI 0.170.1 opens the three read-only tools at `/mcp`. The MCP server now uses FastMCP. The chat still calls it in memory.
- **Decided:** `/mcp` needs a bearer token, and uses the same tokens as the web login, so the database does not change. FastAPI dependencies do not protect MCP tools.
- **Learned:** the old server ignored an invented argument such as `user_id`. FastMCP refuses it.
- **Tested:** all backend tests, and a separate container: no token, a wrong token, only the cookie, an ended login, another website, and a FastMCP client.
- **Not verified:** a real chat answer with the new version, and a real connection from Claude Code.
- **Known limit:** the token gives full access to the account. The image is about 80 MB larger.

## 2026-12-29: Reranker tested, not added (Phase 7, search quality)

- **Tested:** four local reranker models with one self-help book and 24 questions. Without a reranker, the correct topic is in the first 3 chunks for all 24. With one, it is not better, and each search takes at least 1 second longer. See the [results](KNOWLEDGE_SYSTEM.md#improvement-plan-phase-7).
- **Not verified:** a library with several similar books, and questions that the owner writes.

## 2026-12-29: Search small parts, answer from full chunks (Phase 7, search quality)

- **Built:** each chunk is split into parts of up to 800 characters for the search. The model gets the full chunk.
- **Decided:** the parts exist only in Qdrant, because Athena can make them again from the chunks. The database does not change.
- **Decided:** chunks stay at 2,600 characters. In the sample book, 66 of 87 topics fit in one chunk. A limit of 4,000 gives 76, but leaves less space for a second search.
- **Measured:** the sample book has 117 chunks and 342 parts. The embedding input grows by about 14%, because each part repeats the path.
- **Tested:** all backend tests. Books from before this change stay searchable.
- **Not verified:** the effect on real questions.

## 2026-12-29: Each chunk shows its book, chapter, and topic (Phase 7, search quality)

- **Built:** the first line of each chunk is "Book > Chapter > Topic". The embedding, the keyword search, and the model all use it.
- **Decided:** the path is a part of the chunk text, so the database does not change. It needs its own column when a book can be renamed.
- **Learned:** in a book with numbered headings, a heading without a number belongs to the numbered one before it. "Land Holding:" alone does not say that it is about farmers.
- **Tested:** all backend tests, and the paths of all 117 chunks of the self-help book, read one by one.
- **Not verified:** the effect on search and answers.

## 2026-12-29: Chunks follow paragraphs and headings (Phase 7, search quality)

- **Built:** extraction finds headings and paragraphs from the position, size, and font of each line. Each topic starts its own chunk. Page numbers and page headers are removed.
- **Decided:** use PDFium only. Docling is too heavy for this computer. Self-help books are the example, not programming books.
- **Failed, then fixed:** the first rule for page headers also removed real text. It now needs the same text at the same height on three pages. A paragraph could also continue into the next chapter, and an old test found this.
- **Learned:** every hyphen at the end of a line was removed, so "time-consuming" became "timeconsuming", and a search for the correct words could miss it.
- **Measured** on a self-help book of 118 pages: chunks that start with a small letter went from 48 of 92 to 0 of 117.
- **Known limits:** programming books get more very small chunks, and code still has no indentation.
- **Not verified:** other self-help books, and the effect on search and answers.

## 2026-12-29: A simpler plan for the book agent (Phase 7)

- **Decided:** the Books workspace is a personal bookshelf with a status, search, notes, and a summary. No quizzes, study guides, or revision. NotebookLM is the target only for search quality.
- **Decided:** search quality comes first. Reading, chunks, embeddings, and a reranker are tested one at a time, with 40 new questions. 20 more questions stay unused until the final comparison.
- **Learned:** a reranker can help two of the three failed questions. The third needs a table that search does not find.
- **Not built yet:** this entry is only a plan.

## 2026-12-28: Backup and restore (Phase 6, part 1)

- **Built:** `scripts/backup.sh` saves everything in one file, and `scripts/restore.sh` puts it back.
- **Decided:** stop Athena and copy the files of all three stores. They then match each other, and a restore does not pay for embeddings again. The first plan was `pg_dump`, an S3 tool, and a Qdrant snapshot, which needs three steps and more tools.
- **Failed, then fixed:** Ctrl+C did not stop the backup while it saved, because `tar` was the first process in its container and ignored the signal. Docker's `--init` option solves this.
- **Tested:** in a separate Athena with test data. A restore into an empty Athena with new storage passwords, and a restore over changed data, both gave exactly the same tables, PDF, and vectors. Also a damaged file, a wrong file, a full disk, Ctrl+C, and a restore that fails in the middle.
- **Mistake in a test:** a wrong `kill` command stopped the Qdrant of the real Athena for 35 hours. No data was lost. A test must signal only a process that it started.
- **Known limits:** the file is not encrypted. A new main version of PostgreSQL cannot read it.
- **Not verified:** a backup of a large library, and a restore on a second computer.

## 2026-12-28: One roadmap, and direct access to agents

- **Decided:** the blueprint has the only roadmap. Five new direction files are now in `docs/ideas/`, and their useful points are in the blueprint.
- **Decided:** Athena stays one assistant, but you can also open an agent and its workspace directly. Both ways use the same agent.
- **Decided:** the first goal is a book agent at the level of NotebookLM, with its own workspace. Then come the researcher with the Agent Library, memory, and personal capabilities.
- **Proposed:** Athena saves a memory only after you confirm it. A research run cannot read private data.
- **Not used:** PyMuPDF, MinIO, PostgreSQL keyword search, and summaries at upload. Earlier decisions and tests already selected other options.

## 2026-12-26: Notes about chunking, embeddings, Qdrant, and MCP

- **Built:** four learning notes in `docs/notes/`. Each one explains the topic, gives examples, and shows how Athena uses it.
- **Tested:** the Python examples, against a real Qdrant 1.20.4, the OpenAI API, and the MCP SDK. Also all links.
- **Learned:** Athena never tested other chunk sizes. 2,600 characters is a start value.
- **Learned:** the small library has too few vectors for the fast index (HNSW), so Qdrant compares all of them. The results are exact.
- **Not verified:** the commands for the MCP Inspector and for Claude.

## 2026-12-26: Answers from PDFs, with sources (Phase 5)

- **Built:** the chat searches your PDFs through the MCP server. Each answer shows small numbers, and a list of documents and pages. The sources are saved with the chat.
- **Decided:** the model cites passage IDs and never writes page numbers. Athena removes an ID that it did not give, before you see it.
- **Decided:** one loop and no agent registry, because there is only one agent. No document selection, no excerpts, and no neighbouring passages.
- **Failed, then fixed:** the model answered some follow-ups without a search, and invented claims with citations that looked correct. The automatic check gave 24 of 24 for that run. Only a comparison with the pages showed the problem. A better instruction was not enough, so a follow-up to a cited answer must now start with a search.
- **Failed, then fixed:** a question about "my garden plan" did not start a search, because it did not contain the word "document".
- **Tested:** 23 of 24 answers supported by their pages, 6 of 6 unanswerable questions declined, and 10 of 10 general questions without a search. Also all backend and frontend tests, Chrome at desktop and phone sizes, and a PDF with harmful instructions, which the model ignored.
- **Not verified:** a check of the answers by a person, and results on new questions. The instructions were improved with the same questions.
- **Known limits:** the model sometimes answers a book question from its own knowledge, without sources. A valid source does not prove that the sentence is correct.

## 2026-12-26: The MCP server (Phase 4)

- **Built:** one MCP server inside Athena with three tools that only read: `list_documents`, `get_outline`, and `search_documents`. A search can be limited to one document or chapter. The chat does not use the tools yet.
- **Decided:** Athena sets the user for each call, outside the arguments. The model cannot choose the user.
- **Decided:** the server has no port, so no other program can reach it.
- **Decided:** no `get_document_info`, because `list_documents` gives the same data. No `ask_knowledge_base` until an external client needs it.
- **Decided:** a wrong document or chapter ID is an error and not an empty result. An empty result would look as if the book says nothing.
- **Tested:** all backend tests, with calls from two users at the same time, and the tools in the full Docker setup with a real book.

## 2026-12-26: Chapters with smaller titles

- **Fixed:** Athena found no chapters in a PDF without bookmarks, because its titles are only 1.4 times the size of the normal text. The limit was 1.5 and is now 1.3.
- **Tested:** Athena finds all 19 chapters in that PDF. The results for the three test books did not change.
- **Known limit:** a PDF that is already saved keeps its old result. Delete it and upload it again.

## 2026-12-26: Search in PDFs (Phase 3, part 2)

- **Built:** after Athena reads a PDF, OpenAI turns its text into vectors, and Qdrant 1.20.4 stores them. A search combines meaning and exact words. The chat does not use it yet.
- **Decided:** Qdrant scores the keywords itself, so Athena needs no other library for this.
- **Decided:** after the update, saved PDFs wait until the user chooses **Try again**. Their text must not go to OpenAI without a decision.
- **Decided:** if Qdrant is down, documents wait. Athena checks this before it pays for vectors.
- **Measured:** the correct page is in the top 5 for 21 of 24 questions (target: 20). Vectors alone find 22. For 100 random names from the books, hybrid search finds 95 and vectors alone find 45.
- **Changed a rule after a result:** hybrid search had to find at least as many pages as vectors alone, and it found one fewer. The names test was added after that, and it is the reason to keep the keyword search.
- **Tested:** 124 backend and 12 frontend tests, and the full Docker setup with a real book.
- **Known limit:** search did not find a number in a table (question 20).
- **Known limit:** **Try again** pays for all vectors of a document again.

## 2026-12-26: 24 questions to test search (Phase 3)

- **Built:** 24 questions about three free books, with short answers and the correct pages. A small script downloads the books and checks each quote.
- **Decided:** write the questions before search exists, so the search cannot influence them.
- **Decided:** accept every page that answers a question. For example, three pages in Pro Git explain `git fetch` and `git pull`.
- **Tested:** every quote is on its page and complete in one chunk. The check fails for a wrong page and for another edition of a book.
- **Known limit:** all three books are in English and about programming or statistics. Good results do not prove that search works for other books.

## 2026-12-26: Accounts, and a personal assistant

- **Built:** a page to log in or create an account. Athena knows the name of the person and acts as their own assistant. Each account has its own chats, PDFs, and costs.
- **Decided:** an account has a username, an email address, and a password. People log in with the username or the email. Athena sends no email yet, so it does not confirm the address.
- **Decided:** the first account takes over the built-in user, so data from before the login is not lost.
- **Decided:** keep logins in the database and not in a signed token. Then a logout really ends the login, and `.env` needs no new secret.
- **Tested:** 109 backend and 12 frontend tests, and the full Docker setup in Chrome with two accounts and a real GLM answer.
- **Known limit:** anyone who can open Athena can create an account and use the API keys. Wrong passwords have no limit. This is acceptable only while Athena is limited to one machine.
- **Known limit:** Athena knows the name, but nothing else from earlier chats. That needs the memory feature.

## 2026-12-26: New design and logo

- **Built:** a new neutral design for all screens, in the style of a Mac app. It follows the light or dark setting of the system. A simple one-color owl replaces the detailed owl and crescent.
- **Decided:** no accent color, and one font (Inter). The brand pack no longer applies.
- **Tested:** every screen in Chrome with sample data, in light and dark, and on phone widths of 390 and 320 px.

## 2026-12-26: Athena reads PDFs (Phase 3, part 1)

- **Built:** after an upload, Athena reads the PDF, finds its chapters, and saves its text in chunks. The Library shows the chapters, or the reason for a failure and a **Try again** button. Nothing leaves the machine yet.
- **Decided:** use PDFium (`pypdfium2`) and not PyMuPDF. The text and the speed are the same, and the license is simpler for a public repository.
- **Decided:** read each PDF in a separate process with a limit of 10 minutes, 2 GB of memory, and 2,000 pages. This process gets no keys.
- **Decided:** save only chapters, without the smaller parts inside them. Leave out `knowledge_bases` until a second one is necessary.
- **Learned:** without bookmarks, the size of the first line on a page finds the chapters. It found every chapter in three books.
- **Tested:** 91 backend and 10 frontend tests, and the full Docker setup in Chrome with real books. After a forced stop during the work, Athena continued by itself. While it read 1,503 pages, a typical request took 27 ms.
- **Known limit:** repeated page headers stay in the text. Remove them only if they make search worse.
- **Known limit:** if a chapter starts in the middle of a page, the text above it goes to the new chapter.

## 2026-12-26: PDF upload with RustFS

- **Built:** a Library screen to upload, list, and delete PDFs. RustFS 1.1.0 holds the files, and PostgreSQL holds the list. This completes Phase 2.
- **Decided:** Athena finds a duplicate by its content (SHA-256), not by its name.
- **Decided:** save the file before the record, and delete the file before the record. After a failure, the list never shows a document without its file, except if the last step of a delete fails. Then you can delete it again.
- **Decided:** add the document status, page count, and knowledge bases in Phase 3, because nothing uses them yet.
- **Decided:** chat starts and works also when the file storage does not.
- **Tested:** 72 backend and 10 frontend tests with a real RustFS, and the full Docker setup in Chrome: upload, duplicate, wrong file, large file, restart, delete, and storage outage.
- **Fixed:** the third link did not fit in the phone header. On a phone, the links now have no icons.
- **Known limit:** Athena checks only the start of the file. A damaged, encrypted, or scanned PDF is accepted, and Phase 3 will find it.
- **Known limit:** a crash in the middle of an upload can leave an unused file in the storage.

## 2026-12-26: FastAPI learning notes

- **Built:** [a note](notes/fastapi.md) about FastAPI, from the official docs and the installed version. Every Python example was run.
- **Learned:** FastAPI has no size limit for requests by default. Set `max_body_size` before Athena accepts PDF files.

## 2026-12-26: SQLModel, and notes about Pydantic and SQLModel

- **Built:** the 4 tables are now SQLModel classes, and all queries use a session. The database itself did not change, so no migration is needed.
- **Built:** learning notes for [Pydantic](notes/pydantic.md) and [SQLModel](notes/sqlmodel.md).
- **Decided:** use SQLModel from the start, before Phase 3 adds more linked tables. Before this, Athena used SQLAlchemy Core.
- **Decided:** keep the API models separate from the table classes, so a private column cannot reach the browser by accident.
- **Fixed:** new migrations would have stopped with a `NameError`, because they can contain SQLModel types. The template now imports `sqlmodel`.
- **Learned:** a table class does not check its data when it is created. Outside data must go through an API model first.
- **Tested:** all 62 backend tests, the Docker image, a trial migration with a new table, and every Python example in the notes.
- **Known limit:** SQLModel is still at version 0.0.x, so its version is locked. Read the release notes before an update.

## 2026-12-25: Chat with GLM from Together AI

- **Built:** `CHAT_MODEL` in `.env` selects the chat model. A name with a slash uses Together AI, and other names use OpenAI. Each provider has its own key.
- **Decided:** use `zai-org/GLM-5.3-Flash` for now, and possibly go back to `gpt-6-luna` later. Embeddings stay with OpenAI.
- **Fixed:** when OpenAI credit ran out or a spending limit was reached, Athena said "Wait, then try again". OpenAI has new error codes for this, and Athena now knows them.
- **Learned:** Together AI supports the same Responses API, so the OpenAI SDK and most of the code did not change.
- **Known limit:** Together AI often gives only 2 or 3 weeks of notice before it removes a model.

## 2026-12-25: Embedding model chosen

- **Decided:** use OpenAI `text-embedding-3-small` in Phase 3. A book of 235,000 tokens costs about $0.005, and Athena needs no extra service.
- **Decided against:** Together AI, because it has no pay-per-token embedding model. A local model keeps the text private, but this computer has no NVIDIA GPU.
- **Known limit:** OpenAI receives the full text of every document.
- **Not verified:** search quality on real books.

## 2026-12-25: OpenAI learning notes

- **Built:** [a note](notes/openai-sdk.md) about what the OpenAI API offers, from the official docs and the installed SDK.
- **Learned:** the Assistants, Evals, and Videos APIs and self-serve fine-tuning are retired, but the SDK still contains code for them.
- **Known limit:** prices and models change. The note shows the date when it was checked.

## 2026-12-25: Saved conversations

- **Built:** chats are saved in PostgreSQL. The sidebar lists them, and you can open, continue, and delete them. Each chat has its own address, so a refresh keeps it.
- **Decided:** the server loads the history. The browser sends only the new message, or asks for a retry.
- **Decided:** save the question and an empty answer before the call to OpenAI. A retry removes that answer, so an old answer that is saved late cannot come back.
- **Decided:** one built-in user owns every chat, and each chat query checks the owner. This makes it easier to add a login later.
- **Decided:** deleting a chat keeps its costs, because the money is already spent.
- **Tested:** 55 backend and 6 frontend tests, a database upgrade that keeps old costs, a full Docker restart, and Chrome with a fake model: refresh, Stop, retry, delete, and phone size.
- **Not verified:** a real OpenAI answer in a saved chat.
- **Known limit:** opening another chat stops an answer that is still being written. The part that was written is saved.

## 2026-12-25: Redesign of the chat and cost pages (`bb84b90`)

- **Built:** a sidebar, a new start screen, and a 30-day cost chart. The logo's crescent marks each answer.
- **Decided:** build the interface ourselves. The affectUI items put their styles inside the page, and Athena's security policy blocks that.
- **Failed, then fixed:** links broke in the middle of a word.
- **Tested:** 45 backend and 6 frontend tests, the production build, and Chrome at desktop and phone sizes with a fake model.
- **Not verified:** a real OpenAI answer in the new design, and browsers other than Chrome.

## 2026-12-25: Cost tracking (`209a096`)

- **Built:** PostgreSQL, a record for each OpenAI call, and a cost page at `/dashboard`.
- **Decided:** Athena counts its own tokens, so the costs cover only Athena. The page shows the price paid and the full price without caching.
- **Decided:** save the record before the call to OpenAI, so no answer can cost money without a record. As a result, chat needs the database.
- **Failed, then fixed:** the app and the database read the password from different places. Docker Compose now gives both the same one.
- **Learned:** the first restart test compared two empty answers, so it proved nothing. Check that a test has real data.
- **Known limit:** the cost is unknown when an answer is stopped, fails, or uses a model without a saved price.

## 2026-12-25: Phase 1, chat with OpenAI (`8e3ef89`)

- **Built:** answers that appear word by word, with Stop, retry, and clear errors.
- **Decided:** answers never load remote images or run HTML, and links show their full address. A harmful answer could use these to leak private text.
- **Failed, then fixed:** the browser still showed the old page after an update, most likely from its cache. The server now tells it to check for a new version.
- **Known limits:** a page refresh clears the chat. The model sees only the last 20 messages.

## 2026-12-25: Phase 0, foundation (`cc638d6` to `dd9cfa8`)

- **Built:** the blueprint, the backend, the web page, and one Docker command that starts Athena.
- **Decided:** one app with clear parts, not many small services. The storage is PostgreSQL, Qdrant, and RustFS, and each one is added only when a phase needs it.
