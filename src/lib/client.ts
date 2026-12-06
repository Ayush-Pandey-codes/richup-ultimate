"use client";

export interface SessionUser {
  id: string;
  username: string;
  avatar: string;
  isGuest: boolean;
  email: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload && typeof (payload as { error?: unknown }).error === "string"
        ? (payload as { error: string }).error
        : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export async function fetchMe(): Promise<SessionUser | null> {
  try {
    const data = await api<{ user: SessionUser | null }>("/api/auth/me");
    return data.user;
  } catch {
    return null;
  }
}

export async function ensureSession(): Promise<SessionUser> {
  const existing = await fetchMe();
  if (existing) return existing;
  const data = await api<{ user: SessionUser }>("/api/auth/guest", { method: "POST" });
  return data.user;
}

export function formatMoney(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export function timeAgo(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function usePolling(callback: () => void | Promise<void>, intervalMs: number, enabled = true) {
  const ref = { current: callback };
  ref.current = callback;
  return { ref, intervalMs, enabled };
}
