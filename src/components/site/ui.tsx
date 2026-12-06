"use client";

import { useEffect, type ReactNode } from "react";
import { Loader2, Volume2, VolumeX, X } from "lucide-react";
import { useSettings } from "@/lib/sound";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-mint/90 via-sky/80 to-violet/80 shadow-[0_8px_20px_-8px_rgba(56,189,248,0.9)]">
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="4" fill="#07131f" opacity="0.85" />
          <circle cx="9" cy="9" r="1.5" fill="#6ee7b7" />
          <circle cx="15" cy="15" r="1.5" fill="#7dd3fc" />
          <circle cx="15" cy="9" r="1.5" fill="#c4b5fd" />
          <circle cx="9" cy="15" r="1.5" fill="#fcd34d" />
        </svg>
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block text-[15px] font-extrabold tracking-tight text-white">RICHUP</span>
          <span className="block text-[9px] font-bold uppercase tracking-[0.32em] text-mint">Ultimate</span>
        </span>
      )}
    </span>
  );
}

export function SoundToggle() {
  const soundEnabled = useSettings((state) => state.soundEnabled);
  const toggleSound = useSettings((state) => state.toggleSound);
  return (
    <button
      type="button"
      onClick={toggleSound}
      aria-pressed={soundEnabled}
      aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}
      className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-panel/60 text-muted transition hover:text-white"
    >
      {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;
  const width = size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-3xl" : "max-w-lg";

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="presentation" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
        className={`pop-in panel w-full ${width} max-h-[92dvh] overflow-y-auto scroll-thin rounded-b-none p-5 sm:rounded-2xl`}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-lg font-bold text-white">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel2 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted" role="status">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label ?? "Loading"}
    </div>
  );
}

export function Stat({ label, value, accent }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="panel-soft px-3.5 py-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className={`mt-1 text-xl font-extrabold ${accent ?? "text-white"}`}>{value}</p>
    </div>
  );
}
