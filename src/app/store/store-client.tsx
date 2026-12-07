"use client";

import { useState, useCallback } from "react";
import { api } from "@/lib/client";
import { useToast } from "@/components/providers";
import type { CosmeticItemRow } from "@/db/schema";
import type { SessionUser } from "@/lib/client";

interface CosmeticItem extends CosmeticItemRow {
  owned: boolean;
  equipped: boolean;
}

interface EquippedMap {
  token?: string | null;
  board?: string | null;
  emote?: string | null;
}

export default function StoreClient({
  initialUser,
  initialItems,
  initialCoins,
  initialEquipped,
}: {
  initialUser: SessionUser | null;
  initialItems: CosmeticItem[];
  initialCoins: number;
  initialEquipped: EquippedMap;
}) {
  const [user, setUser] = useState<SessionUser | null>(initialUser);
  const [items, setItems] = useState<CosmeticItem[]>(initialItems);
  const [coins, setCoins] = useState(initialCoins);
  const [equipped, setEquipped] = useState<EquippedMap>(initialEquipped);
  const [filter, setFilter] = useState<"all" | "token" | "board" | "emote">("all");
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api<{ items: CosmeticItem[]; coins: number; equipped: EquippedMap }>("/api/cosmetics");
      setItems(data.items);
      setCoins(data.coins);
      setEquipped(data.equipped);
    } catch {
      toast("Failed to refresh store.", "error");
    }
  }, [user, toast]);

  async function purchase(item: CosmeticItem) {
    if (busy) return;
    setBusy(item.id);
    try {
      const res = await api<{ coins: number }>("/api/cosmetics", {
        method: "POST",
        body: JSON.stringify({ action: "purchase", cosmeticId: item.id }),
      });
      setCoins(res.coins);
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, owned: true } : i)));
      toast(`Purchased ${item.name} for ${item.price} coins!`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Purchase failed.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function equip(item: CosmeticItem) {
    if (busy) return;
    setBusy(item.id);
    try {
      await api("/api/cosmetics", {
        method: "POST",
        body: JSON.stringify({ action: "equip", cosmeticId: item.id }),
      });
      setEquipped((prev) => ({ ...prev, [item.type]: item.id }));
      setItems((prev) =>
        prev.map((i) => {
          if (i.type === item.type) return { ...i, equipped: i.id === item.id };
          return i;
        })
      );
      toast(`Equipped ${item.name}.`, "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not equip.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function unequip(type: "token" | "board" | "emote") {
    if (busy) return;
    setBusy(type);
    try {
      await api("/api/cosmetics", {
        method: "POST",
        body: JSON.stringify({ action: "unequip", type }),
      });
      setEquipped((prev) => ({ ...prev, [type]: null }));
      setItems((prev) =>
        prev.map((i) => (i.type === type ? { ...i, equipped: false } : i))
      );
      toast("Unequipped.", "success");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not unequip.", "error");
    } finally {
      setBusy(null);
    }
  }

  const filteredItems = items.filter((item) => filter === "all" || item.type === filter);

  return (
    <div className="mx-auto max-w-5xl py-8 px-4">
      <header className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-white">Cosmetics Store</h1>
          <p className="mt-1 text-sm text-muted">Customize your look with tokens, boards, and emotes.</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="chip border-gold/30 bg-gold/10 text-gold font-mono text-lg">
            {coins.toLocaleString()} coins
          </span>
          {user?.isGuest ? (
            <span className="chip border-sky/30 bg-sky/10 text-sky text-xs">
              Sign in to keep purchases
            </span>
          ) : null}
        </div>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        {(["all", "token", "board", "emote"] as const).map((f) => (
          <button
            key={f}
            type="button"
            className={`btn ${filter === f ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setFilter(f)}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredItems.map((item) => (
          <article
            key={item.id}
            className={`panel relative overflow-hidden ${item.equipped ? "ring-2 ring-emerald-400" : ""}`}
          >
            {item.equipped && (
              <span className="absolute top-2 right-2 badge badge-success text-[9px]">Equipped</span>
            )}
            <div className="flex flex-col items-center gap-3 p-4">
              <span className="text-6xl select-none" role="img" aria-label={item.name}>
                {item.asset}
              </span>
              <div className="text-center w-full">
                <h3 className="font-bold text-white">{item.name}</h3>
                <p className="mt-1 text-xs text-muted line-clamp-2">{item.description}</p>
                <div className="mt-2 flex items-center justify-center gap-2">
                  <span className={`badge ${item.rarity}`}>{item.rarity}</span>
                  {item.isDefault ? (
                    <span className="badge badge-ghost">Free</span>
                  ) : (
                    <span className="chip border-gold/30 bg-gold/10 text-gold font-mono">{item.price} coins</span>
                  )}
                </div>
              </div>
            </div>
            <div className="border-t border-line p-3 flex items-center justify-center gap-2">
              {item.equipped ? (
                <button
                  type="button"
                  className="btn btn-ghost flex-1"
                  onClick={() => unequip(item.type as "token" | "board" | "emote")}
                  disabled={busy === item.id}
                >
                  Unequip
                </button>
              ) : item.owned ? (
                <button
                  type="button"
                  className="btn btn-primary flex-1"
                  onClick={() => equip(item)}
                  disabled={busy === item.id}
                >
                  Equip
                </button>
              ) : item.isDefault ? (
                <button
                  type="button"
                  className="btn btn-primary flex-1"
                  onClick={() => equip(item)}
                  disabled={busy === item.id}
                >
                  Equip (Free)
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary flex-1"
                  onClick={() => purchase(item)}
                  disabled={busy === item.id || coins < item.price}
                >
                  {busy === item.id ? "Buying..." : `Buy ${item.price}`}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {filteredItems.length === 0 && (
        <div className="panel p-8 text-center">
          <p className="text-muted">No items in this category.</p>
        </div>
      )}
    </div>
  );
}