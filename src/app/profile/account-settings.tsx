"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, LogOut, Loader2, Settings2, Trash2 } from "lucide-react";
import { api, type SessionUser } from "@/lib/client";
import { useAuth, useToast } from "@/components/providers";
import { Modal } from "@/components/site/ui";
import { GUEST_AVATARS } from "@/lib/avatars";

export default function AccountSettings({ user }: { user: SessionUser }) {
  const router = useRouter();
  const toast = useToast();
  const { setUser, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [username, setUsername] = useState(user.username);
  const [avatar, setAvatar] = useState(user.avatar);
  const [busy, setBusy] = useState<string | null>(null);

  async function save() {
    setBusy("save");
    try {
      const data = await api<{ user: SessionUser }>("/api/account", {
        method: "PATCH",
        body: JSON.stringify({ username, avatar }),
      });
      setUser(data.user);
      toast("Profile updated.", "success");
      setOpen(false);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update the profile.", "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="btn btn-secondary h-9 min-h-0 px-3 py-1.5 text-xs" onClick={() => setOpen(true)}>
        <Settings2 className="h-4 w-4" /> Edit profile
      </button>
      <button
        type="button"
        className="btn btn-ghost h-9 min-h-0 px-3 py-1.5 text-xs"
        onClick={async () => {
          await logout();
          router.push("/");
        }}
      >
        <LogOut className="h-4 w-4" /> Sign out
      </button>
      <button type="button" className="btn btn-danger h-9 min-h-0 px-3 py-1.5 text-xs" onClick={() => setConfirmDelete(true)}>
        <Trash2 className="h-4 w-4" /> Delete account
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Edit profile" size="sm">
        <div className="space-y-3">
          <div>
            <label htmlFor="profile-username" className="label">Username</label>
            <input id="profile-username" className="input" minLength={3} maxLength={20} value={username} onChange={(event) => setUsername(event.target.value)} />
          </div>
          <div>
            <p className="label">Avatar</p>
            <div className="grid grid-cols-6 gap-1.5">
              {GUEST_AVATARS.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => setAvatar(choice)}
                  aria-pressed={avatar === choice}
                  className={`grid h-10 place-items-center rounded-lg border text-xl ${
                    avatar === choice ? "border-mint bg-mint/10" : "border-line bg-ink"
                  }`}
                >
                  {choice}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className="btn btn-primary w-full" onClick={() => void save()} disabled={busy === "save"}>
            {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save changes
          </button>
        </div>
      </Modal>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete account" size="sm">
        <p className="text-sm text-slate-300">
          This permanently removes your account, sessions and profile. Finished match records are anonymised. This
          cannot be undone.
        </p>
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn btn-ghost flex-1" onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button
            type="button"
            className="btn btn-danger flex-1"
            disabled={busy === "delete"}
            onClick={async () => {
              setBusy("delete");
              try {
                await api("/api/account", { method: "DELETE" });
                await logout();
                router.push("/");
              } catch (error) {
                toast(error instanceof Error ? error.message : "Could not delete the account.", "error");
                setBusy(null);
              }
            }}
          >
            {busy === "delete" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete permanently
          </button>
        </div>
      </Modal>
    </div>
  );
}
