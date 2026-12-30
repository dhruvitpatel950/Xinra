<p align="center">
  <img src="frontend/public/owl.svg" alt="Xinra logo: an owl" width="96">
</p>

# Xinra

**Your Personal AI Operating System**

Xinra (say "ZIN-ruh") is a self-hosted personal AI assistant. The goal is one assistant for your documents, research, learning, coding, and daily tasks, running on your own machine.

**Status: early development.** You can create an account, chat with Xinra in the browser, ask about your PDFs and get answers with page numbers, open your saved chats, and see what it costs.

## Start Xinra

You need [Docker](https://docs.docker.com/engine/install/) with Docker Compose, and a [Together AI API key](https://api.together.ai/settings/projects/~current/api-keys). Together AI charges your account for each message.

```bash
git clone https://github.com/dhruvitpatel950/Xinra.git
cd Xinra
cp .env.example .env
```

Xinra was called Athena before. The database user, the storage login, and the login cookie keep the old name, so that existing data still works.

**Update from Athena:** the Docker project has a new name, so it starts with empty volumes. Before you update, [back up](#back-up-and-restore) and run `docker compose down`, without `-v`. After the update, restore the backup.

Open `.env` and fill in these values:

- `TOGETHER_API_KEY`: your Together AI key.
- `POSTGRES_PASSWORD`: a password for Xinra's own database. Create one with `openssl rand -hex 24`.
- `RUSTFS_SECRET_KEY`: a password for Xinra's file storage. Create another one in the same way.
- `QDRANT_API_KEY`: a password for Xinra's search index. Create another one in the same way.
- `OPENAI_API_KEY`: your [OpenAI key](https://platform.openai.com/api-keys). You need it only for PDFs.

Then start Xinra:

```bash
docker compose up -d --build --wait
```

Open **http://localhost:8000**, choose **Create an account**, and ask a question. After you change `.env`, run the start command again.

**To use OpenAI for chat:** set `CHAT_MODEL=gpt-6-luna` and `OPENAI_API_KEY` in `.env`.

**Update from a version without search:** add `QDRANT_API_KEY` to `.env` before you start Xinra. Then open each book in **Agents**, **Books** and choose **Try again**, because this sends its text to OpenAI.

To stop Xinra:

```bash
docker compose down
```

Do not add `-v` to this command. It deletes all saved chats, costs, and PDFs.

## Back up and restore

**Back up:** run this command in the Xinra folder. Use a folder on another disk, because a backup on the same disk is lost with it.

```bash
./scripts/backup.sh /path/to/backup-folder
```

It saves everything in one file: accounts, chats, costs, PDFs, and the search index. Xinra stops during the backup, so that the data fits together, and then starts again.

> [!WARNING]
> The backup is not encrypted. Anyone who has the file can read your chats and PDFs. It does not contain `.env`, so keep your API keys in another safe place.

**Restore:**

```bash
./scripts/restore.sh /path/to/backup-folder/xinra-2026-12-28-103000.tar.gz
```

This **replaces everything** that is in Xinra now, so it asks you first. If it fails, Xinra stays stopped. Fix the problem and run the command again.

- **New computer:** clone Xinra and create `.env` first. The storage passwords can be new. You do not pay for the search index again.
- **Version:** restore into the same version of Xinra, or into a newer one. If a newer Xinra uses another main version of PostgreSQL, the script stops and changes nothing.
- **Deleted data:** a chat or PDF that you delete stays in your older backups. Delete those files too.

## Your account

Xinra is the personal assistant of the person who is logged in, and calls them by their username. You can log in with your username or your email. Xinra does not send any email. Each account has its own chats, PDFs, and costs. All accounts use the API keys in `.env`, so the owner of the keys pays for everyone.

**Update from a version without a login:** create your own account first. The first account gets everything that is already saved.

**Forgot your password?** Remove it with this command, with your own username in place of `Asha`. Then create an account with the same username immediately. Your data stays.

```bash
docker compose exec postgres psql -U athena -c "UPDATE users SET password_hash = NULL WHERE display_name = 'Asha'"
```

## Your books

Open **Agents** in the sidebar, then **Books**. This is the workspace of the book agent. The text under the shelf says what this agent can and cannot do.

Each book is in **Wishlist**, **Ongoing**, or **Read**, and you can change this at any time.

- **The cover** is the first page of the PDF. Xinra draws it on your machine when you open the shelf for the first time.
- **Add to wishlist** saves a book with only a title and an author. You can add its PDF later.
- **Upload PDF** adds a book with its PDF. It starts in Wishlist, and its title and author come from the PDF. If the PDF does not have them, the title is the file name.
- **Open a book** to read it, to search in it, or to ask about it. It opens at the page where you stopped. This chat searches only that book.
- **Notes** beside the PDF are your own notes, with a page number if you want. They work for a book without a PDF too. Xinra does not search them or send them to an AI provider.
- **Edit** corrects the title and the author. The search text keeps the title from the time of the upload.
- **Deleting a book** also deletes its PDF, its chats, and your notes.

A file can have up to 100 MB. If you upload the same file again, Xinra keeps only one copy.

Xinra then reads the PDF on your machine, lists its chapters, and sends its text to OpenAI to make it searchable. A book of 500 pages costs about half a cent. Scanned pages and PDFs with a password do not work yet.

## Ask about your PDFs

When a PDF is ready, ask about it in the chat, for example "What does my statistics book say about sampling bias?" Xinra searches your PDFs and shows the document and pages under the answer. Click a source to open its page. A page number is the position in the PDF, so it can differ from the printed number.

- After an answer, Xinra names the chat by its subject. This is one more small request to the provider of your chat model. You can rename a chat, and Xinra keeps your name.
- Name the book, or write "my books", so that Xinra knows it must search.
- Xinra checks that each source is a passage that it really found. It cannot check that the passage supports the sentence, so open the page for important facts.
- Xinra sees a few passages in the chat, not the full book. For a summary, use the **Summary** tab on the page of the book.

**Summary:** click **Create summary** once. Xinra sends the full text of the book to the provider of your chat model, and saves a summary of the book and of each chapter. The button shows the approximate price first. Opening the summary again costs nothing. **Create again** replaces it, for the same price.

## Use Xinra from another AI app

Another program on this machine, such as Claude Code, can list and search your PDFs through MCP at **http://localhost:8000/mcp**. It can only read. It needs a login token:

```bash
read -rp "Username: " NAME; read -rsp "Password: " PASSWORD; echo
TOKEN=$(curl -s -o /dev/null -c - http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d @- <<< "{\"login\": \"$NAME\", \"password\": \"$PASSWORD\"}" | awk '/athena_login/ {print $NF}')
claude mcp add --transport http xinra http://localhost:8000/mcp --header "Authorization: Bearer $TOKEN"
```

- If your password contains `"` or `\`, put a `\` before that character.
- The token works for 30 days. **Keep it secret:** it gives the same access to Xinra as your password login, and Claude Code saves it in its settings.
- The passages that the other app finds go to the AI provider of that app.

## See the cost

Click your name in the sidebar, then **Usage**, or go to **http://localhost:8000/usage**. It shows two amounts, in total and for each day:

- **You paid:** the cost with the provider's caching prices.
- **Full price:** the cost if caching did not exist.

Xinra calculates both from the tokens that the AI provider reports for each request. The prices are in `backend/app/services/costs.py`. Update them when a provider changes its prices, and add a price before you use a new model.

## Privacy

Your messages, your username, and the PDF passages that Xinra finds for a question go to the provider of your chat model. The names of your PDFs and their chapters can go too. Your email address stays on your machine.

- **Together AI:** new accounts do not store messages. Check **Prompt storage** in your organization's privacy settings.
- **OpenAI:** Xinra asks OpenAI not to save the responses, but OpenAI can keep logs to detect abuse.

Xinra saves your chats in its database on your machine. They are not encrypted. When you delete a chat, Xinra deletes its messages but keeps its costs.

Your PDF files also stay on your machine, and they are not encrypted. But **the full text of each PDF goes to OpenAI**, which turns it into numbers for the search. Do not upload a PDF if OpenAI must not receive its text.

> [!WARNING]
> Do not open port 8000 to a network or the internet. Xinra uses HTTP, has no limit for wrong passwords, and anyone who can open it can create an account. Docker makes it available only on your own machine.

## Develop

You need Python 3.11 or newer, and Node.js 22.18 or newer. Create `.env` as shown above. Stop the Docker version first, because both use port 8000.

**Storage services:** start them with ports that only your machine can reach. The tests need them too, but they use their own database, file folder (bucket), and search collection.

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --wait postgres rustfs qdrant
```

**Terminal 1: backend**

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload
```

**Terminal 2: frontend**

```bash
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173**. The page updates when you change the code.

**Run the tests:**

```bash
(cd backend && .venv/bin/pytest)
(cd frontend && npm test)
```

**Measure the search and the answers:** see [the results and the commands](docs/KNOWLEDGE_SYSTEM.md#9-evaluation). They send three free books to OpenAI, and passages from them to Together AI.

## Roadmap to the first release

- [x] **Phase 0:** backend, web page, and Docker
- [x] **Phase 1:** chat with an AI model
- [x] **Phase 2:** saved conversations and PDF upload
- [x] **Phase 3:** reading PDFs, and search in your documents
- [x] **Phase 4:** one MCP server for Xinra's tools
- [x] **Phase 5:** answers from your books, with page numbers
- [ ] **Phase 6:** reliability and backups

After the first release: a complete workspace for your books, then a researcher. See the [full roadmap](docs/XINRA_MASTER_BLUEPRINT.md#19-roadmap).

## Technology

| Part | Now | Planned |
|---|---|---|
| Web page | React, TypeScript, Tailwind CSS | |
| Backend | Python, FastAPI, Pydantic AI, FastMCP | |
| AI model | GLM-5.3 Flash from Together AI, or OpenAI. OpenAI embeddings | |
| Storage | PostgreSQL, RustFS, Qdrant | |
| Runtime | Docker Compose | |

## Project folders

| Folder | Contents |
|---|---|
| `backend/` | The API and its tests |
| `frontend/` | The web page |
| `scripts/` | Backup and restore |
| `docs/` | The design documents |

## Design documents

- [Master blueprint](docs/XINRA_MASTER_BLUEPRINT.md): the goal, architecture, and build plan
- [Knowledge system](docs/KNOWLEDGE_SYSTEM.md): how Xinra reads documents and answers questions
- [Ideas](docs/ideas/): details for later phases
- [Development log](docs/XINRA_DEVELOPMENT_LOG.md): what was built, why, and what failed
- [OpenAI notes](docs/notes/openai-sdk.md): what the OpenAI API offers, for learning
- [FastAPI notes](docs/notes/fastapi.md): how to build an API, for learning
- [Pydantic notes](docs/notes/pydantic.md): how to check data, for learning
- [SQLModel notes](docs/notes/sqlmodel.md): how to use the database from Python, for learning
- [Chunking notes](docs/notes/chunking.md): how to split documents for search, for learning
- [Embeddings notes](docs/notes/embeddings.md): how to compare texts by meaning, for learning
- [Qdrant notes](docs/notes/qdrant.md): how to save and search vectors, for learning
- [MCP notes](docs/notes/mcp.md): how to give tools to an AI model, for learning
- [FastAPI and MCP notes](docs/notes/fastapi-mcp.md): how to add an MCP server to a FastAPI app, for learning
- [Pydantic AI notes](docs/notes/pydantic-ai.md): how to build an agent with tools, for learning
