# Personal MCP Ollama Chat

A minimal local app that lets you chat with an Ollama model while maintaining a local MCP memory database about you.

## What it does

- Runs a local chat UI at `http://localhost:3000`
- Sends chat messages to Ollama using `/api/chat`
- Stores your uploaded/pasted data in a local JSON memory database
- Runs a local MCP server over stdio
- The backend acts as the MCP host/client: before every chat response, it searches your personal MCP memory and injects matching context into the Ollama prompt
- If no matching personal data is found, the model is instructed not to invent facts

## Project structure

```txt
personal-mcp-ollama-chat/
  public/
    index.html        # Chat UI
    styles.css        # UI styles
    app.js            # Frontend logic
  src/
    server.js         # Express app + chat orchestration
    mcpServer.js      # MCP server exposing personal memory tools
    mcpClient.js      # MCP client used by Express app
    memoryStore.js    # Local memory database + keyword retrieval
    fileExtractor.js  # Text/PDF/DOCX extraction
    ollama.js         # Ollama API wrapper
  data/
    memory.json       # Auto-created local memory DB
```

## Requirements

- Node.js 20+
- Ollama installed and running locally
- At least one Ollama model pulled locally

## Setup

```bash
cd personal-mcp-ollama-chat
npm install
cp .env.example .env
```

Edit `.env` if needed:

```env
PORT=3000
OLLAMA_HOST=http://localhost:11434
OLLAMA_MODEL=llama3.2:3b
MEMORY_DB_PATH=./data/memory.json
MCP_SERVER_PATH=./src/mcpServer.js
```

Start Ollama in another terminal if it is not already running:

```bash
ollama serve
```

Pull or use any model you want:

```bash
ollama pull llama3.2:3b
```

Run the app:

```bash
npm run dev
```

Open:

```txt
http://localhost:3000
```

## How to use

1. Paste your resume, bio, preferences, project notes, or profile information into **Add text memory**.
2. Or upload `.txt`, `.md`, `.json`, `.csv`, `.pdf`, `.docx`, `.html`, `.xml`, `.yml`, or `.yaml`.
3. Ask questions like:
    - `What do you know about me?`
    - `What is my work experience?`
    - `Summarize my resume.`
    - `What tech stack do I use?`

## MCP tools exposed

The MCP server exposes these tools:

### `add_user_data`

Stores text into the local personal memory database.

Input:

```json
{
	"sourceName": "Resume",
	"text": "...",
	"tags": ["resume", "career"],
	"contentType": "text/plain"
}
```

### `search_user_memory`

Searches the personal memory database.

Input:

```json
{
	"query": "What is my tech stack?",
	"limit": 5
}
```

### `list_memory_stats`

Returns document count, chunk count, and recent sources.

## Important note

Ollama itself does not automatically call MCP tools. This app works like an MCP host:

1. User sends message
2. Express backend searches the local MCP server
3. Matching memory context is added to the system prompt
4. Ollama generates the answer with that context

That gives you the behavior you asked for: when the AI does not know personal data, the app retrieves it from your local MCP memory instead of guessing.

## Security notes

- This project is designed for local use.
- Do not expose this server publicly without authentication.
- Your personal data is stored locally in `data/memory.json`.
- The MCP server is started locally over stdio by the Node backend.

## Reset memory

Stop the app, then delete:

```bash
rm data/memory.json
```

On Windows PowerShell:

```powershell
Remove-Item data/memory.json
```
