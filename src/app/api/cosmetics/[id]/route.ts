import { jsonError, jsonOk, strictRateLimit, readJson, requireUser, securityHeaders } from "@/lib/api";
import { db } from "@/db";
import { cosmeticItems, userCosmetics, userEquipped, users } from "@/db/schema";
import { eq, and } from "drizzle-orm";

export const dynamic = "force-dynamic";

function withSecurity(response: Response): Response {
  const headers = securityHeaders();
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}

export async function POST(request: Request) {
  const auth = await requireUser();
  if ("error" in auth) return withSecurity(auth.error);
  
  const rateLimitResult = await strictRateLimit(request);
  if (!rateLimitResult.allowed) return withSecurity(jsonError(`Too many requests. Please wait ${rateLimitResult.retryAfter} seconds.`, 429));

  const body = await readJson(request);
  const { action, cosmeticId } = body as { action: "purchase" | "equip" | "unequip"; cosmeticId?: string };

  try {
    if (action === "purchase") {
      if (!cosmeticId) return withSecurity(jsonError("Cosmetic ID required.", 400));

      const [item] = await db.select().from(cosmeticItems).where(eq(cosmeticItems.id, cosmeticId)).limit(1);
      if (!item) return withSecurity(jsonError("Cosmetic not found.", 404));
      if (item.isDefault) return withSecurity(jsonError("This item is free for everyone.", 400));

      const [existing] = await db
        .select()
        .from(userCosmetics)
        .where(and(eq(userCosmetics.userId, auth.user.id), eq(userCosmetics.cosmeticId, cosmeticId)))
        .limit(1);
      if (existing) return withSecurity(jsonError("You already own this cosmetic.", 409));

      const [user] = await db.select({ coins: users.coins }).from(users).where(eq(users.id, auth.user.id)).limit(1);
      if (!user) return withSecurity(jsonError("User not found.", 404));

      const userCoins = (user as any).coins ?? 0;
      if (userCoins < item.price) return withSecurity(jsonError(`Not enough coins. Need ${item.price}.`, 400));

      await db.transaction(async (tx) => {
        await tx.insert(userCosmetics).values({ userId: auth.user.id, cosmeticId: item.id });
        await tx.update(users).set({ coins: userCoins - item.price }).where(eq(users.id, auth.user.id));
      });

      return withSecurity(jsonOk({ coins: userCoins - item.price }));
    }

    if (action === "equip") {
      if (!cosmeticId) return withSecurity(jsonError("Cosmetic ID required.", 400));

      const [item] = await db.select().from(cosmeticItems).where(eq(cosmeticItems.id, cosmeticId)).limit(1);
      if (!item) return withSecurity(jsonError("Cosmetic not found.", 404));

      const [owned] = await db
        .select()
        .from(userCosmetics)
        .where(and(eq(userCosmetics.userId, auth.user.id), eq(userCosmetics.cosmeticId, cosmeticId)))
        .limit(1);
      if (!owned && !item.isDefault) return withSecurity(jsonError("You do not own this cosmetic.", 403));

      await db
        .insert(userEquipped)
        .values({ userId: auth.user.id, type: item.type, cosmeticId: item.id })
        .onConflictDoUpdate({ target: [userEquipped.userId, userEquipped.type], set: { cosmeticId: item.id } });

      return withSecurity(jsonOk({ type: item.type, cosmeticId: item.id }));
    }

    if (action === "unequip") {
      const { type } = body as { type: "token" | "board" | "emote" };
      if (!type) return withSecurity(jsonError("Type required.", 400));

      await db.delete(userEquipped).where(and(eq(userEquipped.userId, auth.user.id), eq(userEquipped.type, type)));
      return withSecurity(jsonOk({ type, cosmeticId: null }));
    }

    return withSecurity(jsonError("Invalid action.", 400));
  } catch (error) {
    return withSecurity(jsonError(error instanceof Error ? error.message : "Cosmetic action failed.", 500));
  }
}