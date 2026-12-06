"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, fetchMe, type SessionUser } from "@/lib/client";
import { useSettings } from "@/lib/sound";
import { X } from "lucide-react";

interface ToastItem {
  id: number;
  message: string;
  tone: "info" | "error" | "success";
}

interface AuthValue {
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<SessionUser | null>;
  setUser: (user: SessionUser | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);
const ToastContext = createContext<{ push: (message: string, tone?: ToastItem["tone"]) => void } | null>(null);

export function useAuth(): AuthValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside Providers");
  return context;
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside Providers");
  return context.push;
}

export function Providers({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(1);

  const refresh = useCallback(async () => {
    const next = await fetchMe();
    setUser(next);
    setLoading(false);
    return next;
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("richup:settings");
      if (raw) {
        const parsed = JSON.parse(raw) as { soundEnabled?: boolean; volume?: number };
        if (typeof parsed.soundEnabled === "boolean") useSettings.setState({ soundEnabled: parsed.soundEnabled });
        if (typeof parsed.volume === "number") useSettings.setState({ volume: parsed.volume });
      }
    } catch {
      // Ignore malformed local settings.
    }
    return useSettings.subscribe((state) => {
      try {
        localStorage.setItem("richup:settings", JSON.stringify({ soundEnabled: state.soundEnabled, volume: state.volume }));
      } catch {
        // Storage may be unavailable.
      }
    });
  }, []);

  const push = useCallback((message: string, tone: ToastItem["tone"] = "info") => {
    const id = toastId.current++;
    setToasts((current) => [...current.slice(-3), { id, message, tone }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 4200);
  }, []);

  const logout = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" });
    setUser(null);
    push("Signed out.", "success");
  }, [push]);

  const authValue = useMemo<AuthValue>(
    () => ({ user, loading, refresh, setUser, logout }),
    [user, loading, refresh, logout],
  );

  return (
    <AuthContext.Provider value={authValue}>
      <ToastContext.Provider value={{ push }}>
        {children}
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role="status"
              className={`pop-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur ${
                toast.tone === "error"
                  ? "border-coral/40 bg-[#2a1520]/95 text-rose-100"
                  : toast.tone === "success"
                    ? "border-mint/40 bg-[#0e2a20]/95 text-emerald-50"
                    : "border-line bg-panel/95 text-slate-100"
              }`}
            >
              <p className="flex-1 leading-snug">{toast.message}</p>
              <button
                type="button"
                aria-label="Dismiss notification"
                className="text-muted hover:text-white"
                onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </ToastContext.Provider>
    </AuthContext.Provider>
  );
}
