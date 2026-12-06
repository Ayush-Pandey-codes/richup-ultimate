"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Loader2, LogIn, Plus } from "lucide-react";
import { api, ensureSession, type SessionUser } from "@/lib/client";
import { useAuth, useToast } from "@/components/providers";

interface RoomResponse {
  room: { code: string };
}

export function PlayNowButton({ className = "btn btn-primary", label = "Play now" }: { className?: string; label?: string }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const user = await ensureSession();
          setUser(user);
          router.push("/play");
        } catch (error) {
          toast(error instanceof Error ? error.message : "Could not start a session.", "error");
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
      {busy ? "Starting session" : label}
    </button>
  );
}

export function CreateRoomButton({
  className = "btn btn-secondary",
  mode = "classic",
  isPrivate = true,
  maxPlayers = 4,
  label = "Create room",
}: {
  className?: string;
  mode?: string;
  isPrivate?: boolean;
  maxPlayers?: number;
  label?: string;
}) {
  const router = useRouter();
  const { setUser } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const user = await ensureSession();
          setUser(user);
          const data = await api<RoomResponse>("/api/rooms", {
            method: "POST",
            body: JSON.stringify({ mode, isPrivate, maxPlayers }),
          });
          router.push(`/room/${data.room.code}`);
        } catch (error) {
          toast(error instanceof Error ? error.message : "Could not create a room.", "error");
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
      {label}
    </button>
  );
}

export function JoinCodeForm({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function join() {
    const clean = code.trim().toUpperCase();
    if (clean.length < 4) {
      toast("Enter the 6-character room code.", "error");
      return;
    }
    setBusy(true);
    try {
      const user: SessionUser = await ensureSession();
      setUser(user);
      const data = await api<RoomResponse>("/api/rooms/join", { method: "POST", body: JSON.stringify({ code: clean }) });
      router.push(`/room/${data.room.code}`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not join that room.", "error");
      setBusy(false);
    }
  }

  return (
    <form
      className={compact ? "flex gap-2" : "panel-soft flex flex-col gap-2 p-3 sm:flex-row"}
      onSubmit={(event) => {
        event.preventDefault();
        void join();
      }}
    >
      <label htmlFor="room-code" className="sr-only">
        Room code
      </label>
      <input
        id="room-code"
        className="input font-mono uppercase tracking-[0.28em]"
        placeholder="ROOM CODE"
        maxLength={8}
        autoComplete="off"
        value={code}
        onChange={(event) => setCode(event.target.value.toUpperCase())}
      />
      <button type="submit" className="btn btn-secondary shrink-0" disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
        Join
      </button>
    </form>
  );
}
