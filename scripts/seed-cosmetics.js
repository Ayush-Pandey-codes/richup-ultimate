require('dotenv').config({ path: '.env' });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const defaultCosmetics = [
  // Tokens
  { type: 'token', key: 'token_dice', name: 'Dice', description: 'Classic dice token', asset: '🎲', rarity: 'common', price: 0, isDefault: true },
  { type: 'token', key: 'token_car', name: 'Race Car', description: 'Vintage race car', asset: '🏎️', rarity: 'common', price: 0, isDefault: true },
  { type: 'token', key: 'token_ship', name: 'Battleship', description: 'Heavy battleship', asset: '🚢', rarity: 'common', price: 0, isDefault: true },
  { type: 'token', key: 'token_hat', name: 'Top Hat', description: 'Elegant top hat', asset: '🎩', rarity: 'common', price: 0, isDefault: true },
  { type: 'token', key: 'token_dog', name: 'Scottie Dog', description: 'Loyal terrier', asset: '🐕', rarity: 'common', price: 0, isDefault: true },
  { type: 'token', key: 'token_cat', name: 'Tuxedo Cat', description: 'Fancy feline', asset: '🐈‍⬛', rarity: 'rare', price: 500 },
  { type: 'token', key: 'token_rocket', name: 'Rocket', description: 'To the moon!', asset: '🚀', rarity: 'rare', price: 750 },
  { type: 'token', key: 'token_crown', name: 'Golden Crown', description: 'Fit for a monarch', asset: '👑', rarity: 'epic', price: 2000 },
  { type: 'token', key: 'token_dragon', name: 'Dragon', description: 'Hoard all the gold', asset: '🐉', rarity: 'legendary', price: 5000 },

  // Boards
  { type: 'board', key: 'board_classic', name: 'Classic Board', description: 'The original layout', asset: '🏛️', rarity: 'common', price: 0, isDefault: true },
  { type: 'board', key: 'board_world', name: 'World Tour', description: 'Global landmarks edition', asset: '🌍', rarity: 'common', price: 0, isDefault: true },
  { type: 'board', key: 'board_death_valley', name: 'Death Valley', description: 'Survive the wasteland', asset: '🏜️', rarity: 'rare', price: 1000 },
  { type: 'board', key: 'board_lucky_wheel', name: 'Lucky Wheel', description: 'Spin to win', asset: '🎡', rarity: 'rare', price: 1500 },
  { type: 'board', key: 'board_wonders', name: 'World Wonders', description: 'Ancient and modern wonders', asset: '🗿', rarity: 'epic', price: 3000 },

  // Emotes
  { type: 'emote', key: 'emote_laugh', name: 'Laugh', description: 'Hearty laughter', asset: '😂', rarity: 'common', price: 0, isDefault: true },
  { type: 'emote', key: 'emote_fire', name: 'Fire', description: 'On a hot streak', asset: '🔥', rarity: 'common', price: 0, isDefault: true },
  { type: 'emote', key: 'emote_clap', name: 'Applause', description: 'Well played', asset: '👏', rarity: 'common', price: 0, isDefault: true },
  { type: 'emote', key: 'emote_shock', name: 'Shocked', description: 'Did that just happen?', asset: '😮', rarity: 'common', price: 0, isDefault: true },
  { type: 'emote', key: 'emote_dice', name: 'Dice Roll', description: 'Lucky roll', asset: '🎲', rarity: 'common', price: 0, isDefault: true },
  { type: 'emote', key: 'emote_money', name: 'Money Bag', description: 'Big payout', asset: '💰', rarity: 'rare', price: 300 },
  { type: 'emote', key: 'emote_crown', name: 'King', description: 'Bow before me', asset: '🤴', rarity: 'epic', price: 1000 },
  { type: 'emote', key: 'emote_ghost', name: 'Ghost', description: 'Spooky season', asset: '👻', rarity: 'rare', price: 800 },
];

async function seed() {
  try {
    for (const cosmetic of defaultCosmetics) {
        await pool.query(
          `INSERT INTO "cosmetic_items" ("type", "key", "name", "description", "asset", "rarity", "price", "is_default")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT ("type", "key") DO NOTHING`,
          [cosmetic.type, cosmetic.key, cosmetic.name, cosmetic.description, cosmetic.asset, cosmetic.rarity, cosmetic.price, cosmetic.isDefault ?? false]
        );
    }
    console.log('Default cosmetics seeded successfully');
  } catch (e) {
    console.error('Seed error:', e);
  } finally {
    await pool.end();
  }
}

seed();