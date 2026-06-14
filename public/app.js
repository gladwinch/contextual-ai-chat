const statusEl = document.querySelector('#status');
const messagesEl = document.querySelector('#messages');
const chatForm = document.querySelector('#chatForm');
const messageInput = document.querySelector('#messageInput');
const modelInput = document.querySelector('#modelInput');
const saveTextBtn = document.querySelector('#saveTextBtn');
const uploadBtn = document.querySelector('#uploadBtn');
const toastEl = document.querySelector('#toast');

const state = {
	history: [],
	defaultModel: '',
};

function showToast(message) {
	toastEl.textContent = message;
	toastEl.classList.remove('hidden');
	window.setTimeout(() => toastEl.classList.add('hidden'), 2600);
}

function escapeHtml(value) {
	return String(value)
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#039;');
}

function scrollToBottom() {
	messagesEl.scrollTop = messagesEl.scrollHeight;
}

function addMessage(role, content, sources = []) {
	const wrapper = document.createElement('div');
	wrapper.className = `message ${role}`;

	const bubble = document.createElement('div');
	bubble.className = 'bubble';
	bubble.innerHTML = escapeHtml(content);

	if (false) {
		const sourceList = document.createElement('div');
		sourceList.className = 'source-list';
		sourceList.innerHTML = `<strong>MCP memory used:</strong><br>${sources
			.map(
				(source) =>
					`• ${escapeHtml(source.sourceName || 'unknown')} — ${escapeHtml(source.preview || '')}`
			)
			.join('<br>')}`;
		bubble.appendChild(sourceList);
	}

	wrapper.appendChild(bubble);
	messagesEl.appendChild(wrapper);
	scrollToBottom();
}

async function api(path, options = {}) {
	const response = await fetch(path, options);
	const data = await response.json().catch(() => ({}));
	if (!response.ok || data.ok === false) {
		throw new Error(data.error || `Request failed: ${response.status}`);
	}
	return data;
}

async function refreshStatus() {
	try {
		const health = await api('/api/health');
		state.defaultModel = health.defaultModel || '';
		modelInput.value = modelInput.value || state.defaultModel;

		const ollamaLine = health.ollama?.ok
			? `Ollama: connected (${health.ollama.models?.length || 0} local models found)`
			: `Ollama: not connected (${health.ollama?.error || 'unknown error'})`;

		const stats = health.memory?.stats || health.memory;
		const memoryLine =
			stats?.documents !== undefined
				? `Memory: ${stats.documents} docs, ${stats.chunks} chunks`
				: `Memory: ${health.memory?.error || 'not ready'}`;

		statusEl.textContent = `${ollamaLine}\n${memoryLine}`;
	} catch (error) {
		statusEl.textContent = `Status error: ${error.message}`;
	}
}

saveTextBtn.addEventListener('click', async () => {
	const text = document.querySelector('#memoryText').value.trim();
	const sourceName =
		document.querySelector('#sourceName').value.trim() || 'manual-entry';
	const tags = document
		.querySelector('#tags')
		.value.split(',')
		.map((tag) => tag.trim())
		.filter(Boolean);

	if (!text) return showToast('Paste some text first.');

	saveTextBtn.disabled = true;
	saveTextBtn.textContent = 'Saving...';
	try {
		const result = await api('/api/memory/text', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ text, sourceName, tags }),
		});
		document.querySelector('#memoryText').value = '';
		showToast(`Saved ${result.saved.chunks} chunks to MCP memory.`);
		await refreshStatus();
	} catch (error) {
		showToast(error.message);
	} finally {
		saveTextBtn.disabled = false;
		saveTextBtn.textContent = 'Save to MCP memory';
	}
});

uploadBtn.addEventListener('click', async () => {
	const file = document.querySelector('#fileInput').files[0];
	if (!file) return showToast('Choose a file first.');

	const formData = new FormData();
	formData.append('file', file);
	formData.append('tags', document.querySelector('#fileTags').value || '');

	uploadBtn.disabled = true;
	uploadBtn.textContent = 'Uploading...';
	try {
		const result = await api('/api/memory/upload', {
			method: 'POST',
			body: formData,
		});
		document.querySelector('#fileInput').value = '';
		showToast(`Uploaded ${result.saved.chunks} chunks to MCP memory.`);
		await refreshStatus();
	} catch (error) {
		showToast(error.message);
	} finally {
		uploadBtn.disabled = false;
		uploadBtn.textContent = 'Upload to MCP memory';
	}
});

chatForm.addEventListener('submit', async (event) => {
	event.preventDefault();

	const message = messageInput.value.trim();
	if (!message) return;

	addMessage('user', message);
	state.history.push({ role: 'user', content: message });
	messageInput.value = '';

	const loadingId = `loading_${Date.now()}`;
	const loading = document.createElement('div');
	loading.className = 'message assistant';
	loading.dataset.loadingId = loadingId;
	loading.innerHTML = '<div class="bubble">Thinking with MCP memory...</div>';
	messagesEl.appendChild(loading);
	scrollToBottom();

	try {
		const result = await api('/api/chat', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				message,
				history: state.history.slice(0, -1),
				model: modelInput.value.trim() || state.defaultModel,
			}),
		});

		loading.remove();
		const answer = result.answer || '(No answer returned)';
		addMessage(
			'assistant',
			answer,
			result.usedMemory ? result.sources : []
		);
		state.history.push({ role: 'assistant', content: answer });
	} catch (error) {
		loading.remove();
		addMessage('assistant', `Error: ${error.message}`);
	}
});

refreshStatus();
