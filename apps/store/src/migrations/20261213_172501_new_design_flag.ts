import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres";

/**
 * "Thiết kế mới" flag on products.
 *
 * The column default is true, which is what makes every future upload a new
 * design. Adding it with that default would also flag every product that
 * already exists, leaving nothing for an editor to tick. So the backfill keeps
 * the flag only on the 8 most recent products, the same 8 the home page loads
 * as "latest" today (LATEST_LIMIT in lib/data/home.ts), and clears it on the
 * rest. The home page therefore looks the same right after the migration.
 *
 * `down` drops the columns, so editors' choices are lost on rollback.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products" ADD COLUMN "is_new_design" boolean DEFAULT true;
  ALTER TABLE "products" ADD COLUMN "new_design_at" timestamp(3) with time zone;
  CREATE INDEX "products_is_new_design_idx" ON "products" USING btree ("is_new_design");
  CREATE INDEX "products_new_design_at_idx" ON "products" USING btree ("new_design_at");
  WITH "recent" AS (
    SELECT "id" FROM "products" ORDER BY "created_at" DESC, "id" DESC LIMIT 8
  )
  UPDATE "products" SET
    "is_new_design" = ("id" IN (SELECT "id" FROM "recent")),
    "new_design_at" = CASE
      WHEN "id" IN (SELECT "id" FROM "recent") THEN "created_at"
      ELSE NULL
    END;`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "products_is_new_design_idx";
  DROP INDEX "products_new_design_at_idx";
  ALTER TABLE "products" DROP COLUMN "is_new_design";
  ALTER TABLE "products" DROP COLUMN "new_design_at";`);
}
