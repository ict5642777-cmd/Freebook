// Separate in-memory tokens (zero localStorage/sessionStorage token storage).
// HttpOnly cookies issued by the server preserve sessions cleanly across browser refreshes.
let userMemoryToken: string | null = null;
let adminMemoryToken: string | null = null;

let userUnauthorizedHandler: (() => void) | null = null;
let adminUnauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  userMemoryToken = token;
}

export function getAuthToken(): string | null {
  return userMemoryToken;
}

export function setAdminAuthToken(token: string | null) {
  adminMemoryToken = token;
}

export function getAdminAuthToken(): string | null {
  return adminMemoryToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  userUnauthorizedHandler = handler;
}

export function setAdminUnauthorizedHandler(handler: (() => void) | null) {
  adminUnauthorizedHandler = handler;
}

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'FreebookSPA',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (userMemoryToken) {
    headers['Authorization'] = `Bearer ${userMemoryToken}`;
  }
  const res = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      userMemoryToken = null;
      userUnauthorizedHandler?.();
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function adminApiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'FreebookSPA',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (adminMemoryToken) {
    headers['Authorization'] = `Bearer ${adminMemoryToken}`;
  }
  const res = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      adminMemoryToken = null;
      adminUnauthorizedHandler?.();
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    return `"${str.replace(/"/g, '""')}"`;
  };
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
