/**
 * ReachInbox Frontend -- Centralized API Client
 *
 * Wraps the native fetch() API with:
 * - Automatic JWT Bearer token injection from localStorage
 * - Cookie-based auth fallback via credentials: 'include'
 * - Typed JSON response parsing
 * - Normalized error propagation
 *
 * The base URL is resolved from NEXT_PUBLIC_API_URL at build time,
 * defaulting to http://localhost:4000 for local development.
 */

const API_BASE_URL: string =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

/**
 * Retrieves the stored JWT access token from browser localStorage.
 * Returns null on server-side rendering or when no token is present.
 */
function resolveAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('reachinbox_token');
}

/**
 * Constructs the standard request headers for every outbound API call.
 * Includes Content-Type and Authorization when a token is available.
 */
function buildRequestHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const token = resolveAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

/**
 * Processes the fetch Response object, extracting JSON on success
 * or throwing a structured error on failure.
 */
async function processResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errorPayload: { error?: string; message?: string } = {};
    try {
      errorPayload = await response.json();
    } catch {
      // Response body is not valid JSON -- fall through to generic error
    }

    const errorMessage =
      errorPayload.message ||
      errorPayload.error ||
      `Request failed with status ${response.status}`;

    throw new Error(errorMessage);
  }

  return response.json() as Promise<T>;
}

// ---------------------------------------------------------------------------
// Public API Methods
// ---------------------------------------------------------------------------

/**
 * Performs an authenticated GET request to the specified API path.
 */
export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: buildRequestHeaders(),
    credentials: 'include',
  });

  return processResponse<T>(response);
}

/**
 * Performs an authenticated POST request with a JSON body.
 */
export async function apiPost<T>(
  path: string,
  body?: Record<string, unknown>
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: buildRequestHeaders(),
    credentials: 'include',
    body: body ? JSON.stringify(body) : undefined,
  });

  return processResponse<T>(response);
}

/**
 * Performs an authenticated DELETE request to the specified API path.
 */
export async function apiDelete<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'DELETE',
    headers: buildRequestHeaders(),
    credentials: 'include',
  });

  return processResponse<T>(response);
}

/**
 * Returns the full SSE stream URL with the JWT token as a query parameter.
 * EventSource does not support custom headers, so token must be in the URL.
 */
export function buildSSEUrl(): string {
  const token = resolveAccessToken();
  return `${API_BASE_URL}/api/emails/events${token ? `?token=${token}` : ''}`;
}

/**
 * Returns the raw API base URL for external reference.
 */
export function getApiBaseUrl(): string {
  return API_BASE_URL;
}
