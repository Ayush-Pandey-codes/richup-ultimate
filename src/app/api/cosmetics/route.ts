import { jsonError, jsonOk, requireUser, securityHeaders } from "@/lib/api";
import { db } from "@/db";
import { cosmeticItems, userCosmetics, userEquipped } from "@/db/schema";
import { eq, and } from "drizzle-orm";

export const dynamic = "force-dynamic";

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function GET() {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);

  try {
    const items = await db.select().from(cosmeticItems).where(eq(cosmeticItems.isDefault, true));
    const owned = await db
      .select({ cosmeticId: userCosmetics.cosmeticId })
      .from(userCosmetics)
      .where(eq(userCosmetics.userId, auth.user.id));
    const equipped = await db
      .select({ type: userEquipped.type, cosmeticId: userEquipped.cosmeticId })
      .from(userEquipped)
      .where(eq(userEquipped.userId, auth.user.id));

    const ownedSet = new Set(owned.map((o) => o.cosmeticId));
    const equippedMap = new Map(equipped.map((e) => [e.type, e.cosmeticId]));

    return withSecurity(jsonOk({
      items: items.map((item) => ({
        ...item,
        owned: ownedSet.has(item.id),
        equipped: equippedMap.get(item.type) === item.id,
      })),
      ownedIds: [...ownedSet],
      equipped: Object.fromEntries(equippedMap),
    }));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Failed to load cosmetics.", 500));
  }
}