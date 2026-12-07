import { getCurrentUser } from "@/lib/auth";
import { db } from "@/db";
import { cosmeticItems, userCosmetics, userEquipped, users } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import StoreClient from "./store-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Store — Richup Ultimate" };

export default async function StorePage() {
  const user = await getCurrentUser();
  let items: Awaited<ReturnType<typeof getStoreData>> = { items: [], coins: 0, equipped: {} };

  async function getStoreData() {
    if (!user) return { items: [], coins: 0, equipped: {} };
    const allItems = await db.select().from(cosmeticItems);
    const owned = await db
      .select({ cosmeticId: userCosmetics.cosmeticId })
      .from(userCosmetics)
      .where(eq(userCosmetics.userId, user.id));
    const equipped = await db
      .select({ type: userEquipped.type, cosmeticId: userEquipped.cosmeticId })
      .from(userEquipped)
      .where(eq(userEquipped.userId, user.id));
    const [userRow] = await db.select({ coins: users.coins }).from(users).where(eq(users.id, user.id)).limit(1);

    const ownedSet = new Set(owned.map((o) => o.cosmeticId));
    const equippedMap = new Map(equipped.map((e) => [e.type, e.cosmeticId]));

    return {
      items: allItems.map((item) => ({
        ...item,
        owned: ownedSet.has(item.id) || item.isDefault,
        equipped: equippedMap.get(item.type) === item.id,
      })),
      coins: (userRow as any)?.coins ?? 0,
      equipped: Object.fromEntries(equippedMap),
    };
  }

  try {
    items = await getStoreData();
  } catch (error) {
    console.error("store load failed", error);
  }

  return <StoreClient initialUser={user} initialItems={items.items} initialCoins={items.coins} initialEquipped={items.equipped} />;
}