import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_media_purpose" AS ENUM('product', 'lookbookModel', 'lookbookCover', 'lookbookProduct', 'content', 'archived');
  ALTER TABLE "media" ADD COLUMN "purpose" "enum_media_purpose" DEFAULT 'content' NOT NULL;
  CREATE INDEX "media_purpose_idx" ON "media" USING btree ("purpose");`);

  // Backfill the purpose of images that already exist.
  //
  // This is plain SQL on purpose. Updating through the Payload API would bump
  // "media"."updatedAt", and a Lookbook asset approval is bound to that value
  // (mediaRevision). Every approval would turn stale (ASSET_QA_STALE).
  //
  // Precedence, first match wins:
  //   1. used by a product (thumbnail or gallery)  -> product
  //   2. used as a Lookbook cover in any version   -> lookbookCover
  //   3. PNG/WebP used as a Look model, any version -> lookbookModel
  //   4. used as a Lookbook editorial product image -> lookbookProduct
  //   5. unused original upload "bb-<n>.jpg", replaced by "bb-<n>-2048.jpg" -> archived
  //   6. anything else keeps the default "content"
  //
  // Product usage wins over Lookbook usage, so a live product photo is never
  // reclassified. "Any version" is used for Lookbook roles because the latest
  // draft may have dropped an image that an earlier version still used.
  // Rows are only touched while they still hold the default value.
  await db.execute(sql`
  UPDATE "media" SET "purpose" = CASE
    WHEN "id" IN (
      SELECT "thumbnail_id" FROM "products" WHERE "thumbnail_id" IS NOT NULL
      UNION
      SELECT "image_id" FROM "products_images" WHERE "image_id" IS NOT NULL
    ) THEN 'product'::"public"."enum_media_purpose"
    WHEN "id" IN (
      SELECT "cover_id" FROM "lookbooks" WHERE "cover_id" IS NOT NULL
      UNION
      SELECT "version_cover_id" FROM "_lookbooks_v" WHERE "version_cover_id" IS NOT NULL
    ) THEN 'lookbookCover'::"public"."enum_media_purpose"
    WHEN "mime_type" IN ('image/png', 'image/webp') AND "id" IN (
      SELECT "model_image_id" FROM "lookbooks_looks" WHERE "model_image_id" IS NOT NULL
      UNION
      SELECT "model_image_id" FROM "_lookbooks_v_version_looks" WHERE "model_image_id" IS NOT NULL
    ) THEN 'lookbookModel'::"public"."enum_media_purpose"
    WHEN "id" IN (
      SELECT "editorial_image_id" FROM "lookbooks_looks_products" WHERE "editorial_image_id" IS NOT NULL
      UNION
      SELECT "editorial_image_id" FROM "_lookbooks_v_version_looks_products" WHERE "editorial_image_id" IS NOT NULL
    ) THEN 'lookbookProduct'::"public"."enum_media_purpose"
    WHEN "filename" ~ '^bb-[0-9]+[.]jpe?g$' THEN 'archived'::"public"."enum_media_purpose"
    ELSE "purpose"
  END
  WHERE "purpose" = 'content';`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "media_purpose_idx";
  ALTER TABLE "media" DROP COLUMN "purpose";
  DROP TYPE "public"."enum_media_purpose";`);
}
