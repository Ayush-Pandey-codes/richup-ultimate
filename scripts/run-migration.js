require('dotenv').config({ path: '.env' });
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function runMigration() {
  try {
    // Create cosmetic_items table
    await pool.query(`
      CREATE TABLE "cosmetic_items" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "type" varchar(16) NOT NULL,
        "key" varchar(64) NOT NULL,
        "name" varchar(64) NOT NULL,
        "description" text,
        "asset" varchar(128) NOT NULL,
        "rarity" varchar(16) DEFAULT 'common' NOT NULL,
        "price" integer DEFAULT 0 NOT NULL,
        "is_default" boolean DEFAULT false NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `);
    console.log('Created cosmetic_items table');

    // Create user_cosmetics table
    await pool.query(`
      CREATE TABLE "user_cosmetics" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "cosmetic_id" uuid NOT NULL REFERENCES "cosmetic_items"("id") ON DELETE cascade,
        "acquired_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `);
    console.log('Created user_cosmetics table');

    // Create user_equipped table
    await pool.query(`
      CREATE TABLE "user_equipped" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "type" varchar(16) NOT NULL,
        "cosmetic_id" uuid REFERENCES "cosmetic_items"("id") ON DELETE set null
      );
    `);
    console.log('Created user_equipped table');

    // Create indexes
    await pool.query(`CREATE UNIQUE INDEX "cosmetic_items_type_key_idx" ON "cosmetic_items" USING btree ("type","key");`);
    await pool.query(`CREATE INDEX "cosmetic_items_type_idx" ON "cosmetic_items" USING btree ("type");`);
    await pool.query(`CREATE UNIQUE INDEX "user_cosmetics_user_cosmetic_idx" ON "user_cosmetics" USING btree ("user_id","cosmetic_id");`);
    await pool.query(`CREATE INDEX "user_cosmetics_user_idx" ON "user_cosmetics" USING btree ("user_id");`);
    await pool.query(`CREATE UNIQUE INDEX "user_equipped_user_type_idx" ON "user_equipped" USING btree ("user_id","type");`);
    console.log('Created indexes');

    console.log('All migrations applied successfully');
  } catch (e) {
    console.error('Migration error:', e);
  } finally {
    await pool.end();
  }
}

runMigration();