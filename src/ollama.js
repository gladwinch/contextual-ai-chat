export async function chatWithOllama({ host, model, messages, options = {} }) {
	const url = `${host.replace(/\/$/, '')}/api/chat`;
	const response = await fetch(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			model,
			messages,
			stream: false,
			options,
		}),
	});

	if (!response.ok) {
		const body = await response.text();
		throw new Error(`Ollama request failed (${response.status}): ${body}`);
	}

	return response.json();
}

export async function checkOllama(host) {
	try {
		const response = await fetch(`${host.replace(/\/$/, '')}/api/tags`);
		if (!response.ok)
			return { ok: false, error: `HTTP ${response.status}` };
		const data = await response.json();
		return { ok: true, models: data.models || [] };
	} catch (error) {
		return { ok: false, error: error.message };
	}
}
