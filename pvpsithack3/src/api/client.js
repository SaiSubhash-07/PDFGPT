function resolveApiBase() {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (raw) {
    return raw.endsWith('/api') ? raw : `${raw}/api`;
  }
  if (import.meta.env.PROD) {
    console.error('VITE_API_BASE_URL is not configured for production build.');
    return '/api';
  }
  return 'http://127.0.0.1:8000/api';
}

export const API_BASE = resolveApiBase();

const TOKEN_KEY = 'workshopnotes_token';

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setAuthToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    setAuthToken('');
    window.dispatchEvent(new CustomEvent('workshopnotes:unauthorized'));
  }

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      errMsg = data.detail || data.message || errMsg;
    } catch {
      // ignore parse failure
    }
    throw new Error(errMsg);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res.text();
}

export function getDocumentFileUrl(docId) {
  return `${API_BASE}/documents/${docId}/file`;
}

/**
 * Streams Server-Sent Events from POST /api/chat/stream with AbortController support.
 */
export async function streamChatSSE(payload, handlers, signal) {
  const token = getAuthToken();
  const res = await fetch(`${API_BASE}/chat/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    let msg = `Stream error (${res.status})`;
    try {
      const err = await res.json();
      msg = err.detail || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const rawEvents = buffer.split(/\r?\n\r?\n/);
    buffer = rawEvents.pop() || '';

    for (const block of rawEvents) {
      if (!block.trim()) continue;
      let eventType = 'message';
      const dataLines = [];
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (!dataLines.length) continue;
      const rawData = dataLines.join('\n');
      try {
        const parsed = JSON.parse(rawData);
        handlers[eventType]?.(parsed);
      } catch {
        handlers[eventType]?.({ raw: rawData });
      }
    }
  }
}
