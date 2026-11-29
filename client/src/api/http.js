// One place that talks HTTP - like a Retrofit instance + interceptor.
// Every call goes through request(), so base URL, JSON handling and
// error shape are handled once.

// trailing slash stripped so "https://x.onrender.com/" doesn't become "//api"
const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');

// Thrown for any non-2xx response. `details` is whatever the API sent
// (validation issues, insufficient stock list...), so screens can show it.
export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(method, path, { body, query } = {}) {
  let url = `${BASE_URL}/api${path}`;
  if (query) {
    // drop empty values so we don't send ?from=&to=
    const params = new URLSearchParams(
      Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== ''),
    );
    if ([...params].length) url += `?${params}`;
  }

  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running?', 0);
  }

  if (res.status === 204) return null; // DELETE: no body

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(json.error?.message ?? `Request failed (${res.status})`, res.status, json.error?.details);
  }
  return json; // { data, meta? }
}

export const http = {
  get: (path, query) => request('GET', path, { query }),
  post: (path, body) => request('POST', path, { body }),
  put: (path, body) => request('PUT', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  delete: (path) => request('DELETE', path),
};
