import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

function getTextFromToolResult(result) {
	const text = result?.content
		?.filter((item) => item.type === 'text')
		?.map((item) => item.text)
		?.join('\n');
	return text || '';
}

function parseToolJson(result) {
	const text = getTextFromToolResult(result);
	if (!text) return null;
	try {
		return JSON.parse(text);
	} catch {
		return { raw: text };
	}
}

export class PersonalMcpClient {
	constructor() {
		this.client = null;
		this.transport = null;
		this.connected = false;
	}

	async connect() {
		if (this.connected) return;

		const serverPath = path.resolve(
			projectRoot,
			process.env.MCP_SERVER_PATH || './src/mcpServer.js'
		);

		this.transport = new StdioClientTransport({
			command: process.execPath,
			args: [serverPath],
			cwd: projectRoot,
			env: {
				...process.env,
				MEMORY_DB_PATH:
					process.env.MEMORY_DB_PATH || './data/memory.json',
			},
		});

		this.client = new Client({
			name: 'personal-mcp-ollama-chat-host',
			version: '1.0.0',
		});

		await this.client.connect(this.transport);
		this.connected = true;
	}

	async callTool(name, args = {}) {
		await this.connect();
		return this.client.callTool({ name, arguments: args });
	}

	async addUserData(payload) {
		const result = await this.callTool('add_user_data', payload);
		return parseToolJson(result);
	}

	async searchUserMemory(query, limit = 5) {
		const result = await this.callTool('search_user_memory', {
			query,
			limit,
		});
		return parseToolJson(result) || { query, matches: [] };
	}

	async getStats() {
		const result = await this.callTool('list_memory_stats', {});
		return parseToolJson(result);
	}

	async close() {
		if (!this.connected) return;
		await this.client?.close?.();
		this.connected = false;
	}
}
