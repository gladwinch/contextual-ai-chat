import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const STOPWORDS = new Set([
	'a',
	'an',
	'and',
	'are',
	'as',
	'at',
	'be',
	'but',
	'by',
	'for',
	'from',
	'has',
	'have',
	'he',
	'her',
	'his',
	'i',
	'in',
	'is',
	'it',
	'its',
	'me',
	'my',
	'myself',
	'of',
	'on',
	'or',
	'our',
	'she',
	'that',
	'the',
	'their',
	'there',
	'this',
	'to',
	'was',
	'we',
	'were',
	'what',
	'when',
	'where',
	'who',
	'why',
	'with',
	'you',
	'your',
]);

const ABOUT_ME_PATTERNS = [
	/about\s+me/i,
	/know\s+about\s+me/i,
	/who\s+am\s+i/i,
	/my\s+profile/i,
	/my\s+resume/i,
	/my\s+data/i,
	/my\s+info/i,
	/my\s+information/i,
];

function normalizeText(value = '') {
	return String(value)
		.toLowerCase()
		.replace(/[^a-z0-9+#.\s-]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function tokenize(value = '') {
	return normalizeText(value)
		.split(' ')
		.filter(Boolean)
		.filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

function chunkText(text, maxWords = 180, overlap = 30) {
	const words = String(text || '')
		.replace(/\s+/g, ' ')
		.trim()
		.split(' ')
		.filter(Boolean);
	if (!words.length) return [];

	const chunks = [];
	let start = 0;
	while (start < words.length) {
		const end = Math.min(words.length, start + maxWords);
		chunks.push(words.slice(start, end).join(' '));
		if (end === words.length) break;
		start = Math.max(0, end - overlap);
	}
	return chunks;
}

function createId(prefix) {
	return `${prefix}_${crypto.randomUUID()}`;
}

function safeResolve(filePath) {
	return path.resolve(process.cwd(), filePath);
}

export class MemoryStore {
	constructor(dbPath = './data/memory.json') {
		this.dbPath = safeResolve(dbPath);
		this.db = { version: 1, documents: [] };
	}

	async load() {
		await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
		try {
			const raw = await fs.readFile(this.dbPath, 'utf8');
			this.db = JSON.parse(raw);
			if (!Array.isArray(this.db.documents)) this.db.documents = [];
		} catch (error) {
			if (error.code !== 'ENOENT') throw error;
			await this.save();
		}
	}

	async save() {
		await fs.mkdir(path.dirname(this.dbPath), { recursive: true });
		await fs.writeFile(
			this.dbPath,
			JSON.stringify(this.db, null, 2),
			'utf8'
		);
	}

	async addDocument({
		sourceName = 'manual-entry',
		text = '',
		tags = [],
		contentType = 'text/plain',
	}) {
		const cleanedText = String(text || '')
			.replace(/\u0000/g, '')
			.trim();
		if (!cleanedText) {
			throw new Error('No text was found to store.');
		}

		const now = new Date().toISOString();
		const chunks = chunkText(cleanedText).map((chunk, index) => ({
			id: createId('chunk'),
			index,
			text: chunk,
			tokens: tokenize(chunk),
			charCount: chunk.length,
		}));

		const doc = {
			id: createId('doc'),
			sourceName,
			tags: Array.isArray(tags) ? tags.filter(Boolean) : [],
			contentType,
			createdAt: now,
			updatedAt: now,
			rawCharCount: cleanedText.length,
			chunkCount: chunks.length,
			chunks,
		};

		this.db.documents.unshift(doc);
		await this.save();

		return {
			id: doc.id,
			sourceName: doc.sourceName,
			chunks: doc.chunkCount,
			characters: doc.rawCharCount,
			createdAt: doc.createdAt,
		};
	}

	search(query = '', limit = 5) {
		const normalizedQuery = normalizeText(query);
		const terms = tokenize(query);
		const aboutMeIntent = ABOUT_ME_PATTERNS.some((pattern) =>
			pattern.test(query)
		);
		const max = Math.min(Math.max(Number(limit) || 5, 1), 12);

		const scored = [];

		for (const doc of this.db.documents) {
			for (const chunk of doc.chunks || []) {
				let score = 0;
				const chunkTextNormalized = normalizeText(chunk.text);
				const chunkTokenSet = new Set(
					chunk.tokens || tokenize(chunk.text)
				);

				if (aboutMeIntent && terms.length < 2) score += 1.5;
				if (
					normalizedQuery &&
					chunkTextNormalized.includes(normalizedQuery)
				)
					score += 4;

				for (const term of terms) {
					if (chunkTokenSet.has(term)) score += 1.5;
					if (chunkTextNormalized.includes(term)) score += 0.75;
					if (normalizeText(doc.sourceName).includes(term))
						score += 0.5;
					if (
						(doc.tags || []).some((tag) =>
							normalizeText(tag).includes(term)
						)
					)
						score += 0.5;
				}

				if (!terms.length && aboutMeIntent) score += 1;

				if (score > 0 || (aboutMeIntent && scored.length < max * 2)) {
					scored.push({
						score,
						documentId: doc.id,
						chunkId: chunk.id,
						sourceName: doc.sourceName,
						tags: doc.tags || [],
						createdAt: doc.createdAt,
						text: chunk.text,
					});
				}
			}
		}

		return scored
			.sort(
				(a, b) =>
					b.score - a.score ||
					new Date(b.createdAt) - new Date(a.createdAt)
			)
			.slice(0, max);
	}

	stats() {
		const documents = this.db.documents.length;
		const chunks = this.db.documents.reduce(
			(sum, doc) => sum + (doc.chunkCount || 0),
			0
		);
		const characters = this.db.documents.reduce(
			(sum, doc) => sum + (doc.rawCharCount || 0),
			0
		);
		const latest = this.db.documents[0]?.createdAt || null;

		return { documents, chunks, characters, latest, dbPath: this.dbPath };
	}

	listSources(limit = 20) {
		return this.db.documents.slice(0, limit).map((doc) => ({
			id: doc.id,
			sourceName: doc.sourceName,
			tags: doc.tags || [],
			createdAt: doc.createdAt,
			chunks: doc.chunkCount,
			characters: doc.rawCharCount,
		}));
	}
}

export function formatMemoryContext(matches = []) {
	if (!matches.length) return 'No relevant personal memory was found.';

	return matches
		.map((match, index) => {
			const source = match.sourceName
				? `Source: ${match.sourceName}`
				: 'Source: unknown';
			const tags = match.tags?.length
				? ` Tags: ${match.tags.join(', ')}`
				: '';
			return `[Memory ${index + 1}] ${source}.${tags}\n${match.text}`;
		})
		.join('\n\n');
}
