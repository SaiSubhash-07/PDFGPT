function resolveApiBase() {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (raw) {
    const cleanRoot = raw.replace(/\/api$/i, '');
    return `${cleanRoot}/api`;
  }
  if (import.meta.env.PROD) {
    console.error('VITE_API_BASE_URL is not configured for production build.');
    return '';
  }
  return 'http://127.0.0.1:8000/api';
}

export const API_BASE = resolveApiBase();
export const IS_API_CONFIGURED = Boolean(API_BASE);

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

function createCombinedSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timerId =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort(new Error('RequestTimeout'));
        }, timeoutMs)
      : null;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timerId !== null) clearTimeout(timerId);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function buildApiError(res) {
  const status = res.status;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  let detail = '';

  if (contentType.includes('application/json')) {
    try {
      const data = await res.json();
      if (Array.isArray(data?.detail)) {
        detail = data.detail.map((d) => d?.msg || JSON.stringify(d)).join('; ');
      } else {
        detail = data?.detail || data?.message || '';
      }
    } catch {
      // ignore invalid JSON payload
    }
  } else if (contentType.includes('text/html')) {
    detail =
      status >= 502 && status <= 504
        ? `Backend gateway error (${status}). The Render service may be waking up or restarting.`
        : `Unexpected HTML error page (${status}). Check VITE_API_BASE_URL configuration.`;
  }

  if (!detail) {
    if (status === 401) detail = 'Session expired or invalid. Please sign in again.';
    else if (status === 413) detail = 'File exceeds maximum upload size limit.';
    else if (status === 422) detail = 'Submitted data could not be processed (HTTP 422).';
    else if (status === 429) detail = 'Rate limit reached. Please wait briefly and try again.';
    else if (status === 502 || status === 503 || status === 504) {
      detail = `Backend temporarily unavailable (HTTP ${status}). Retry in a few seconds.`;
    } else {
      detail = `Request failed (${status})`;
    }
  }

  const err = new Error(detail);
  err.status = status;
  return err;
}

export async function apiRequest(path, options = {}) {
  if (!IS_API_CONFIGURED) {
    const cfgErr = new Error(
      'Production API URL is not configured (VITE_API_BASE_URL missing on Vercel).'
    );
    cfgErr.status = 0;
    throw cfgErr;
  }

  const {
    timeoutMs = 30000,
    expectText = false,
    signal: externalSignal,
    ...fetchOptions
  } = options;

  const token = getAuthToken();
  const headers = new Headers(fetchOptions.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(fetchOptions.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const { signal, didTimeout, cleanup } = createCombinedSignal(externalSignal, timeoutMs);

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers,
      signal,
    });
  } catch (err) {
    if (didTimeout()) {
      const tErr = new Error('Request timed out. The backend may be cold-starting or busy.');
      tErr.status = 504;
      throw tErr;
    }
    if (err?.name === 'AbortError') throw err;
    const netErr = new Error(
      'Unable to reach the backend server. Check your connection or backend status.'
    );
    netErr.status = 0;
    throw netErr;
  } finally {
    cleanup();
  }

  if (res.status === 401) {
    setAuthToken('');
    window.dispatchEvent(new CustomEvent('workshopnotes:unauthorized'));
  }

  if (!res.ok) {
    throw await buildApiError(res);
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('application/json')) {
    return res.json();
  }
  if (!expectText && contentType.includes('text/html')) {
    const htmlErr = new Error(
      'Unexpected HTML response from API endpoint. Verify VITE_API_BASE_URL points to the Render backend.'
    );
    htmlErr.status = 502;
    throw htmlErr;
  }
  return res.text();
}

export function getDocumentFileUrl(docId) {
  return `${API_BASE}/documents/${docId}/file`;
}

/**
 * Streams Server-Sent Events from POST /api/chat/stream with AbortController + timeout support.
 */
export async function streamChatSSE(payload, handlers, externalSignal, options = {}) {
  if (!IS_API_CONFIGURED) {
    throw new Error('Production API URL is not configured (VITE_API_BASE_URL missing on Vercel).');
  }
  const { timeoutMs = 90000 } = options;
  const { signal, didTimeout, cleanup } = createCombinedSignal(externalSignal, timeoutMs);

  const token = getAuthToken();
  let res;
  try {
    res = await fetch(`${API_BASE}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (res.status === 401) {
      setAuthToken('');
      window.dispatchEvent(new CustomEvent('workshopnotes:unauthorized'));
    }

    if (!res.ok) {
      throw await buildApiError(res);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      throw new Error(
        'Unexpected HTML response instead of SSE stream. Verify VITE_API_BASE_URL configuration.'
      );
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
  } catch (err) {
    if (didTimeout()) {
      const tErr = new Error('AI stream timed out. Please retry your question.');
      tErr.status = 504;
      throw tErr;
    }
    throw err;
  } finally {
    cleanup();
  }
}
