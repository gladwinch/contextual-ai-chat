import path from 'node:path';
import mammoth from 'mammoth';
import pdf from 'pdf-parse';

const TEXT_EXTENSIONS = new Set([
	'.txt',
	'.md',
	'.json',
	'.csv',
	'.log',
	'.html',
	'.htm',
	'.xml',
	'.yml',
	'.yaml',
]);

export async function extractTextFromUpload(file) {
	if (!file?.buffer) throw new Error('No file buffer received.');

	const ext = path.extname(file.originalname || '').toLowerCase();
	const mime = file.mimetype || '';

	if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/')) {
		return file.buffer.toString('utf8');
	}

	if (ext === '.docx' || mime.includes('wordprocessingml.document')) {
		const result = await mammoth.extractRawText({ buffer: file.buffer });
		return result.value;
	}

	if (ext === '.pdf' || mime === 'application/pdf') {
		const result = await pdf(file.buffer);
		return result.text;
	}

	// Last fallback: many exported files are still UTF-8 text with unknown MIME.
	const fallback = file.buffer.toString('utf8');
	const printableRatio =
		fallback.replace(/[\x20-\x7E\n\r\t]/g, '').length /
		Math.max(fallback.length, 1);
	if (fallback.trim() && printableRatio < 0.2) return fallback;

	throw new Error(`Unsupported file type: ${file.originalname || mime}`);
}
