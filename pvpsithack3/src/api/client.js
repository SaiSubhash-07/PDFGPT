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
const MAX_DIAGNOSTIC_ENTRIES = 60;
const diagnosticLog = [];
const inflightGetRequests = new Map();

const TIMEOUT_PROFILES = {
  health: 12000,
  poll: 20000,
  auth: 25000,
  upload: 180000,
  summary: 180000,
  stream: 120000,
  default: 45000,
};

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

export function isBrowserOnline() {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export function getApiDiagnostics() {
  return [...diagnosticLog];
}

function recordDiagnostic(entry) {
  const cleanEntry = {
    ts: new Date().toISOString(),
    method: entry.method,
    endpoint: entry.endpoint,
    durationMs: Math.round(entry.durationMs || 0),
    status: entry.status ?? 0,
    retries: entry.retries || 0,
    category: entry.category || 'OK',
    online: isBrowserOnline(),
  };
  diagnosticLog.push(cleanEntry);
  if (diagnosticLog.length > MAX_DIAGNOSTIC_ENTRIES) {
    diagnosticLog.shift();
  }
  if (cleanEntry.category !== 'OK' && cleanEntry.category !== 'ABORTED') {
    console.warn('[PDFGPT API]', cleanEntry);
  } else if (import.meta.env.DEV) {
    console.debug('[PDFGPT API]', cleanEntry);
  }
}

function sanitizeEndpointForLog(path) {
  const [pathname] = String(path || '').split('?');
  return pathname || '/';
}

function resolveTimeoutMs(path, method, explicitTimeoutMs) {
  if (Number.isFinite(explicitTimeoutMs) && explicitTimeoutMs > 0) {
    return explicitTimeoutMs;
  }
  const cleanPath = sanitizeEndpointForLog(path);
  if (cleanPath === '/health') return TIMEOUT_PROFILES.health;
  if (cleanPath.startsWith('/auth/')) return TIMEOUT_PROFILES.auth;
  if (cleanPath === '/documents/upload') return TIMEOUT_PROFILES.upload;
  if (cleanPath.startsWith('/summaries/generate')) return TIMEOUT_PROFILES.summary;
  if (cleanPath === '/chat/stream') return TIMEOUT_PROFILES.stream;
  if (method === 'GET' && (cleanPath === '/documents' || cleanPath === '/notifications')) {
    return TIMEOUT_PROFILES.poll;
  }
  return TIMEOUT_PROFILES.default;
}

function isSafeRetryableMethod(method) {
  const upper = String(method || 'GET').toUpperCase();
  return upper === 'GET' || upper === 'HEAD';
}

function createApiError(message, { status = 0, category = 'HTTP_ERROR', retryAfterMs = 0, retryable = false } = {}) {
  const err = new Error(message);
  err.status = status;
  err.category = category;
  err.code = category;
  err.retryAfterMs = retryAfterMs;
  err.retryable = retryable;
  err.isNetworkError = category === 'OFFLINE' || category === 'TIMEOUT' || category === 'NETWORK_OR_CORS' || category === 'GATEWAY';
  return err;
}

function parseRetryAfterMs(res) {
  const raw = res.headers?.get?.('retry-after');
  if (!raw) return 0;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(8000, Math.max(300, Math.round(seconds * 1000)));
  }
  return 0;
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

function sleepAbortable(ms, externalSignal, waitForOnline = false) {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (externalSignal?.aborted) {
      const abortErr = new Error('Request aborted');
      abortErr.name = 'AbortError';
      abortErr.category = 'ABORTED';
      reject(abortErr);
      return;
    }

    let settled = false;
    let timerId = null;

    const finish = (cb, arg) => {
      if (settled) return;
      settled = true;
      if (timerId !== null) clearTimeout(timerId);
      if (externalSignal) externalSignal.removeEventListener('abort', onAbort);
      if (waitForOnline && typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
      }
      cb(arg);
    };

    const onAbort = () => {
      const abortErr = new Error('Request aborted');
      abortErr.name = 'AbortError';
      abortErr.category = 'ABORTED';
      finish(reject, abortErr);
    };

    const onOnline = () => finish(resolve);

    timerId = setTimeout(() => finish(resolve), ms);
    if (externalSignal) externalSignal.addEventListener('abort', onAbort, { once: true });
    if (waitForOnline && typeof window !== 'undefined' && !isBrowserOnline()) {
      window.addEventListener('online', onOnline, { once: true });
    }
  });
}

async function buildApiError(res) {
  const status = res.status;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const retryAfterMs = parseRetryAfterMs(res);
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

  let category = 'HTTP_ERROR';
  let retryable = false;
  if (status === 401) {
    category = 'AUTH';
  } else if (status === 429) {
    category = 'RATE_LIMIT';
    retryable = true;
  } else if (status === 502 || status === 503 || status === 504) {
    category = 'GATEWAY';
    retryable = true;
  }

  if (!detail) {
    if (status === 401) detail = 'Session expired or invalid. Please sign in again.';
    else if (status === 413) detail = 'File exceeds maximum upload size limit.';
    else if (status === 422) detail = 'Submitted data could not be processed (HTTP 422).';
    else if (status === 429) detail = 'Rate limit reached. Please wait briefly and try again.';
    else if (status === 502 || status === 503 || status === 504) {
      detail = `Backend temporarily unavailable (HTTP ${status}). The server may be waking up.`;
    } else {
      detail = `Request failed (${status})`;
    }
  }

  return createApiError(detail, { status, category, retryAfterMs, retryable });
}

function normalizeNetworkError(err, didTimeout) {
  if (didTimeout) {
    return createApiError(
      'Request timed out. The server may be waking up from sleep or handling a busy connection.',
      { status: 504, category: 'TIMEOUT', retryable: true }
    );
  }
  if (err?.name === 'AbortError' || err?.category === 'ABORTED') {
    const abortErr = new Error(err?.message || 'Request aborted');
    abortErr.name = 'AbortError';
    abortErr.category = 'ABORTED';
    abortErr.status = 0;
    return abortErr;
  }
  if (!isBrowserOnline()) {
    return createApiError(
      'You appear to be offline. Reconnect your mobile or Wi-Fi connection to continue.',
      { status: 0, category: 'OFFLINE', retryable: false }
    );
  }
  return createApiError(
    'Unable to reach the backend server. Check your connection, wait a few seconds if the server is waking up, or verify CORS.',
    { status: 0, category: 'NETWORK_OR_CORS', retryable: true }
  );
}

async function executeSingleAttempt(path, fetchOptions, headers, timeoutMs, externalSignal) {
  const { signal, didTimeout, cleanup } = createCombinedSignal(externalSignal, timeoutMs);
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers,
      signal,
    });
  } catch (err) {
    throw normalizeNetworkError(err, didTimeout());
  } finally {
    cleanup();
  }
  return res;
}

export async function apiRequest(path, options = {}) {
  if (!IS_API_CONFIGURED) {
    const cfgErr = createApiError(
      'Production API URL is not configured (VITE_API_BASE_URL missing on Vercel).',
      { status: 0, category: 'CONFIG_MISSING', retryable: false }
    );
    recordDiagnostic({ method: options.method || 'GET', endpoint: sanitizeEndpointForLog(path), status: 0, category: 'CONFIG_MISSING' });
    throw cfgErr;
  }

  const {
    timeoutMs: explicitTimeoutMs,
    expectText = false,
    signal: externalSignal,
    retries,
    retry = true,
    retryBaseDelayMs = 650,
    dedupe,
    ...fetchOptions
  } = options;

  const method = String(fetchOptions.method || 'GET').toUpperCase();
  const isSafe = isSafeRetryableMethod(method);
  const timeoutMs = resolveTimeoutMs(path, method, explicitTimeoutMs);
  const endpoint = sanitizeEndpointForLog(path);
  const maxRetries =
    retry === false || !isSafe
      ? 0
      : Number.isInteger(retries) && retries >= 0
      ? retries
      : 2;

  const shouldDedupe = isSafe && dedupe !== false && !externalSignal;
  const dedupeKey = `${method}:${path}`;
  if (shouldDedupe && inflightGetRequests.has(dedupeKey)) {
    return inflightGetRequests.get(dedupeKey);
  }

  const runPromise = (async () => {
    const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const token = getAuthToken();
    const headers = new Headers(fetchOptions.headers || {});
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    const hasBody = fetchOptions.body !== undefined && fetchOptions.body !== null;
    if (hasBody && !(fetchOptions.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    let attempt = 0;
    let lastError = null;

    while (attempt <= maxRetries) {
      let res;
      try {
        res = await executeSingleAttempt(path, { ...fetchOptions, method }, headers, timeoutMs, externalSignal);
      } catch (err) {
        lastError = err;
        if (err.category === 'ABORTED' || !err.retryable || attempt >= maxRetries) {
          recordDiagnostic({
            method,
            endpoint,
            durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
            status: err.status || 0,
            retries: attempt,
            category: err.category || 'NETWORK_OR_CORS',
          });
          throw err;
        }
        const jitter = Math.floor(Math.random() * 250);
        const backoff = Math.min(5000, retryBaseDelayMs * 2 ** attempt) + jitter;
        attempt += 1;
        await sleepAbortable(backoff, externalSignal, err.category === 'OFFLINE');
        continue;
      }

      // Guard for single-shot mocked fetch in unit tests returning undefined on subsequent retries
      if (!res || typeof res.ok !== 'boolean') {
        if (lastError) throw lastError;
        throw createApiError('Empty response received from fetch transport.', {
          status: 0,
          category: 'NETWORK_OR_CORS',
        });
      }

      if (res.status === 401) {
        setAuthToken('');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('workshopnotes:unauthorized'));
        }
        const authErr = await buildApiError(res);
        recordDiagnostic({
          method,
          endpoint,
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
          status: 401,
          retries: attempt,
          category: 'AUTH',
        });
        throw authErr;
      }

      if (!res.ok) {
        const httpErr = await buildApiError(res);
        lastError = httpErr;
        if (httpErr.retryable && isSafe && attempt < maxRetries) {
          const jitter = Math.floor(Math.random() * 250);
          const backoff = httpErr.retryAfterMs || Math.min(5000, retryBaseDelayMs * 2 ** attempt) + jitter;
          attempt += 1;
          await sleepAbortable(backoff, externalSignal);
          continue;
        }
        recordDiagnostic({
          method,
          endpoint,
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
          status: httpErr.status,
          retries: attempt,
          category: httpErr.category,
        });
        throw httpErr;
      }

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/json')) {
        const data = await res.json();
        recordDiagnostic({
          method,
          endpoint,
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
          status: res.status,
          retries: attempt,
          category: 'OK',
        });
        return data;
      }
      if (!expectText && contentType.includes('text/html')) {
        const htmlErr = createApiError(
          'Unexpected HTML response from API endpoint. Verify VITE_API_BASE_URL points to the Render backend.',
          { status: 502, category: 'GATEWAY' }
        );
        recordDiagnostic({
          method,
          endpoint,
          durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
          status: 502,
          retries: attempt,
          category: 'GATEWAY',
        });
        throw htmlErr;
      }
      const txt = await res.text();
      recordDiagnostic({
        method,
        endpoint,
        durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
        status: res.status,
        retries: attempt,
        category: 'OK',
      });
      return txt;
    }

    throw lastError || createApiError('Request failed after retries.', { status: 0, category: 'NETWORK_OR_CORS' });
  })();

  if (shouldDedupe) {
    inflightGetRequests.set(dedupeKey, runPromise);
    const cleanupDedupe = () => {
      if (inflightGetRequests.get(dedupeKey) === runPromise) {
        inflightGetRequests.delete(dedupeKey);
      }
    };
    runPromise.then(cleanupDedupe, cleanupDedupe);
  }

  return runPromise;
}

export function getDocumentFileUrl(docId) {
  return `${API_BASE}/documents/${docId}/file`;
}

/**
 * Subscribe to browser network/tab lifecycle recovery events (online, visible, pageshow).
 */
export function subscribeNetworkRecovery({ onRecover, onOffline } = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const handleOnline = () => onRecover?.('online');
  const handleOffline = () => onOffline?.('offline');
  const handleVisibility = () => {
    if (!document.hidden) onRecover?.('visibility');
  };
  const handlePageShow = (e) => {
    if (e.persisted || !document.hidden) onRecover?.('pageshow');
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('pageshow', handlePageShow);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('pageshow', handlePageShow);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}

/**
 * Sequential non-overlapping poller with visibility/offline pause and exponential backoff on transient failures.
 */
export function createSequentialPoller({
  task,
  intervalMs = 2500,
  maxBackoffMs = 15000,
  runImmediately = false,
}) {
  let stopped = false;
  let timerId = null;
  let failStreak = 0;
  let activeController = null;
  let running = false;

  const clearTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const isPausedByEnvironment = () => {
    const hidden = typeof document !== 'undefined' && document.hidden;
    return hidden || !isBrowserOnline();
  };

  const scheduleNext = (delay) => {
    clearTimer();
    if (stopped || isPausedByEnvironment()) return;
    timerId = setTimeout(() => {
      void executeOnce();
    }, delay);
  };

  const executeOnce = async () => {
    if (stopped || running || isPausedByEnvironment()) return;
    running = true;
    clearTimer();
    activeController = new AbortController();
    let ok = false;
    try {
      ok = await task(activeController.signal);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        ok = false;
      } else {
        ok = true;
      }
    } finally {
      activeController = null;
      running = false;
    }

    if (stopped) return;
    if (ok !== false) {
      failStreak = 0;
      scheduleNext(intervalMs);
    } else {
      failStreak = Math.min(failStreak + 1, 5);
      const backoff = Math.min(maxBackoffMs, Math.round(intervalMs * 1.6 ** failStreak));
      scheduleNext(backoff);
    }
  };

  const unsubscribe = subscribeNetworkRecovery({
    onRecover: () => {
      if (!stopped) {
        failStreak = 0;
        void executeOnce();
      }
    },
    onOffline: () => {
      clearTimer();
    },
  });

  if (runImmediately) {
    void executeOnce();
  } else {
    scheduleNext(intervalMs);
  }

  return {
    triggerNow: () => {
      if (!stopped) void executeOnce();
    },
    stop: () => {
      stopped = true;
      clearTimer();
      unsubscribe();
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
    },
  };
}

async function streamSSEEndpoint(endpointPath, payload, handlers, externalSignal, options = {}) {
  if (!IS_API_CONFIGURED) {
    throw createApiError('Production API URL is not configured (VITE_API_BASE_URL missing on Vercel).', {
      status: 0,
      category: 'CONFIG_MISSING',
    });
  }
  const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const {
    timeoutMs = TIMEOUT_PROFILES.stream,
    timeoutMessage = 'AI stream timed out. Please retry your request.',
  } = options;
  const { signal, didTimeout, cleanup } = createCombinedSignal(externalSignal, timeoutMs);

  const token = getAuthToken();
  let res;
  try {
    res = await fetch(`${API_BASE}${endpointPath}`, {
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
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('workshopnotes:unauthorized'));
      }
    }

    if (!res.ok) {
      const apiErr = await buildApiError(res);
      recordDiagnostic({
        method: 'POST',
        endpoint: endpointPath,
        durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
        status: apiErr.status,
        retries: 0,
        category: apiErr.category,
      });
      throw apiErr;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html')) {
      throw createApiError(
        'Unexpected HTML response instead of SSE stream. Verify VITE_API_BASE_URL configuration.',
        { status: 502, category: 'GATEWAY' }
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
    recordDiagnostic({
      method: 'POST',
      endpoint: endpointPath,
      durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
      status: res.status,
      retries: 0,
      category: 'OK',
    });
  } catch (err) {
    if (err?.category && err?.status !== undefined) {
      throw err;
    }
    const normalized = normalizeNetworkError(err, didTimeout());
    if (normalized.category === 'TIMEOUT') {
      normalized.message = timeoutMessage;
    }
    recordDiagnostic({
      method: 'POST',
      endpoint: endpointPath,
      durationMs: (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime,
      status: normalized.status || 0,
      retries: 0,
      category: normalized.category,
    });
    throw normalized;
  } finally {
    cleanup();
  }
}

/**
 * Streams Server-Sent Events from POST /api/chat/stream with AbortController + timeout support.
 */
export async function streamChatSSE(payload, handlers, externalSignal, options = {}) {
  return streamSSEEndpoint('/chat/stream', payload, handlers, externalSignal, {
    timeoutMs: options.timeoutMs || TIMEOUT_PROFILES.stream,
    timeoutMessage: 'AI stream timed out. Please retry your question.',
  });
}

/**
 * Streams real stage updates & generated Study Guide from POST /api/summaries/generate/stream.
 */
export async function streamSummarySSE(payload, handlers, externalSignal, options = {}) {
  return streamSSEEndpoint('/summaries/generate/stream', payload, handlers, externalSignal, {
    timeoutMs: options.timeoutMs || TIMEOUT_PROFILES.summary,
    timeoutMessage: 'Study guide generation timed out. Try fewer documents or Retry.',
  });
}
