import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_media_watermark_profile" AS ENUM('editorial', 'ecommerce', 'social');
  CREATE TYPE "public"."enum_media_visible_watermark_mode" AS ENUM('auto', 'omit');
  CREATE TYPE "public"."enum_media_protection_status" AS ENUM('pending', 'protected', 'manual_review', 'unprotected', 'failed');
  ALTER TABLE "media" ADD COLUMN "watermark_profile" "enum_media_watermark_profile" DEFAULT 'ecommerce';
  ALTER TABLE "media" ADD COLUMN "visible_watermark_mode" "enum_media_visible_watermark_mode" DEFAULT 'auto';
  ALTER TABLE "media" ADD COLUMN "campaign_allow_visible_omit" boolean DEFAULT false;
  ALTER TABLE "media" ADD COLUMN "protection_status" "enum_media_protection_status" DEFAULT 'unprotected';
  ALTER TABLE "media" ADD COLUMN "watermark_id" varchar;
  ALTER TABLE "media" ADD COLUMN "protection_manifest" jsonb;
  ALTER TABLE "media" ADD COLUMN "protection_error" varchar;
  ALTER TABLE "media" ADD COLUMN "protected_at" timestamp(3) with time zone;
  CREATE INDEX "media_watermark_id_idx" ON "media" USING btree ("watermark_id");`);
}

export async function down({
  db,
  payload,
  req,
}: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "media_watermark_id_idx";
  ALTER TABLE "media" DROP COLUMN "watermark_profile";
  ALTER TABLE "media" DROP COLUMN "visible_watermark_mode";
  ALTER TABLE "media" DROP COLUMN "campaign_allow_visible_omit";
  ALTER TABLE "media" DROP COLUMN "protection_status";
  ALTER TABLE "media" DROP COLUMN "watermark_id";
  ALTER TABLE "media" DROP COLUMN "protection_manifest";
  ALTER TABLE "media" DROP COLUMN "protection_error";
  ALTER TABLE "media" DROP COLUMN "protected_at";
  DROP TYPE "public"."enum_media_watermark_profile";
  DROP TYPE "public"."enum_media_visible_watermark_mode";
  DROP TYPE "public"."enum_media_protection_status";`);
}
