import 'dotenv/config';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { MemoryStore } from './memoryStore.js';

const store = new MemoryStore(
	process.env.MEMORY_DB_PATH || './data/memory.json'
);
await store.load();

const server = new McpServer({
	name: 'personal-memory-mcp',
	version: '1.0.0',
});

server.registerTool(
	'add_user_data',
	{
		description:
			'Store text about the user in the local personal memory database.',
		inputSchema: {
			sourceName: z.string().default('manual-entry'),
			text: z.string().min(1),
			tags: z.array(z.string()).default([]),
			contentType: z.string().default('text/plain'),
		},
	},
	async ({ sourceName, text, tags, contentType }) => {
		const saved = await store.addDocument({
			sourceName,
			text,
			tags,
			contentType,
		});
		return {
			content: [{ type: 'text', text: JSON.stringify(saved, null, 2) }],
		};
	}
);

server.registerTool(
	'search_user_memory',
	{
		description:
			'Search the local personal memory database for facts about the user.',
		inputSchema: {
			query: z.string().min(1),
			limit: z.number().int().min(1).max(12).default(5),
		},
	},
	async ({ query, limit }) => {
		const matches = store.search(query, limit);
		return {
			content: [
				{
					type: 'text',
					text: JSON.stringify({ query, matches }, null, 2),
				},
			],
		};
	}
);

server.registerTool(
	'list_memory_stats',
	{
		description: 'Return memory database statistics and recent sources.',
		inputSchema: {},
	},
	async () => {
		const payload = {
			stats: store.stats(),
			recentSources: store.listSources(10),
		};
		return {
			content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
		};
	}
);

const transport = new StdioServerTransport();
await server.connect(transport);
