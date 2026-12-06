import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pages_blocks_runway_lookbook_presentation" AS ENUM('full', 'embedded');
  CREATE TYPE "public"."enum__pages_v_blocks_runway_lookbook_presentation" AS ENUM('full', 'embedded');
  CREATE TYPE "public"."enum_lookbooks_asset_reviews_decision" AS ENUM('pending', 'approved', 'rejected');
  CREATE TYPE "public"."enum_lookbooks_content_kind" AS ENUM('runway', 'editorial');
  CREATE TYPE "public"."enum_lookbooks_theme" AS ENUM('studio-light', 'studio-dark');
  CREATE TYPE "public"."enum_lookbooks_presentation_preset" AS ENUM('runway-v1');
  CREATE TYPE "public"."enum_lookbooks_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__lookbooks_v_version_asset_reviews_decision" AS ENUM('pending', 'approved', 'rejected');
  CREATE TYPE "public"."enum__lookbooks_v_version_content_kind" AS ENUM('runway', 'editorial');
  CREATE TYPE "public"."enum__lookbooks_v_version_theme" AS ENUM('studio-light', 'studio-dark');
  CREATE TYPE "public"."enum__lookbooks_v_version_presentation_preset" AS ENUM('runway-v1');
  CREATE TYPE "public"."enum__lookbooks_v_version_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__lookbooks_v_published_locale" AS ENUM('vi', 'en', 'fr', 'ar');
  CREATE TABLE "pages_blocks_runway_lookbook" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"lookbook_id" integer,
  	"presentation" "enum_pages_blocks_runway_lookbook_presentation" DEFAULT 'embedded',
  	"cta_label" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_runway_lookbook" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"lookbook_id" integer,
  	"presentation" "enum__pages_v_blocks_runway_lookbook_presentation" DEFAULT 'embedded',
  	"cta_label" varchar,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "lookbooks_looks_products" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"product_id" integer,
  	"variant_hint" varchar,
  	"editorial_image_id" integer
  );
  
  CREATE TABLE "lookbooks_looks" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"look_key" varchar,
  	"model_image_id" integer,
  	"editorial_only" boolean DEFAULT false
  );
  
  CREATE TABLE "lookbooks_looks_locales" (
  	"title" varchar,
  	"caption" varchar,
  	"alt" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" varchar NOT NULL
  );
  
  CREATE TABLE "lookbooks_asset_reviews" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"role" varchar,
  	"media_id" integer,
  	"derivative_revision" varchar,
  	"policy_version" varchar,
  	"decision" "enum_lookbooks_asset_reviews_decision" DEFAULT 'pending',
  	"notes" varchar,
  	"reviewer_id" integer,
  	"reviewed_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "lookbooks" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"cover_id" integer,
  	"season" varchar,
  	"collection_ref" varchar,
  	"content_kind" "enum_lookbooks_content_kind" DEFAULT 'runway',
  	"theme" "enum_lookbooks_theme" DEFAULT 'studio-light',
  	"presentation_loop" boolean DEFAULT true,
  	"presentation_preset" "enum_lookbooks_presentation_preset" DEFAULT 'runway-v1',
  	"release_media" jsonb,
  	"archived_at" timestamp(3) with time zone,
  	"source_lookbook_id" integer,
  	"slug" varchar,
  	"slug_lock" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_lookbooks_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "lookbooks_locales" (
  	"title" varchar,
  	"description" varchar,
  	"campaign_label" varchar,
  	"seo_title" varchar,
  	"seo_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_lookbooks_v_version_looks_products" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"product_id" integer,
  	"variant_hint" varchar,
  	"editorial_image_id" integer,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_lookbooks_v_version_looks" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"look_key" varchar,
  	"model_image_id" integer,
  	"editorial_only" boolean DEFAULT false,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_lookbooks_v_version_looks_locales" (
  	"title" varchar,
  	"caption" varchar,
  	"alt" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "_lookbooks_v_version_asset_reviews" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"role" varchar,
  	"media_id" integer,
  	"derivative_revision" varchar,
  	"policy_version" varchar,
  	"decision" "enum__lookbooks_v_version_asset_reviews_decision" DEFAULT 'pending',
  	"notes" varchar,
  	"reviewer_id" integer,
  	"reviewed_at" timestamp(3) with time zone,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_lookbooks_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_cover_id" integer,
  	"version_season" varchar,
  	"version_collection_ref" varchar,
  	"version_content_kind" "enum__lookbooks_v_version_content_kind" DEFAULT 'runway',
  	"version_theme" "enum__lookbooks_v_version_theme" DEFAULT 'studio-light',
  	"version_presentation_loop" boolean DEFAULT true,
  	"version_presentation_preset" "enum__lookbooks_v_version_presentation_preset" DEFAULT 'runway-v1',
  	"version_release_media" jsonb,
  	"version_archived_at" timestamp(3) with time zone,
  	"version_source_lookbook_id" integer,
  	"version_slug" varchar,
  	"version_slug_lock" boolean DEFAULT true,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__lookbooks_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"snapshot" boolean,
  	"published_locale" "enum__lookbooks_v_published_locale",
  	"latest" boolean,
  	"autosave" boolean
  );
  
  CREATE TABLE "_lookbooks_v_locales" (
  	"version_title" varchar,
  	"version_description" varchar,
  	"version_campaign_label" varchar,
  	"version_seo_title" varchar,
  	"version_seo_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  ALTER TABLE "media" ALTER COLUMN "protection_status" SET DEFAULT 'pending';
  ALTER TABLE "media" ALTER COLUMN "prefix" SET DEFAULT 'cms/originals';
  ALTER TABLE "media" ALTER COLUMN "protection_status" SET DEFAULT 'pending';
  ALTER TABLE "media" ALTER COLUMN "prefix" SET DEFAULT 'cms/originals';
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "lookbooks_id" integer;
  ALTER TABLE "pages_blocks_runway_lookbook" ADD CONSTRAINT "pages_blocks_runway_lookbook_lookbook_id_lookbooks_id_fk" FOREIGN KEY ("lookbook_id") REFERENCES "public"."lookbooks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_blocks_runway_lookbook" ADD CONSTRAINT "pages_blocks_runway_lookbook_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_runway_lookbook" ADD CONSTRAINT "_pages_v_blocks_runway_lookbook_lookbook_id_lookbooks_id_fk" FOREIGN KEY ("lookbook_id") REFERENCES "public"."lookbooks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_runway_lookbook" ADD CONSTRAINT "_pages_v_blocks_runway_lookbook_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lookbooks_looks_products" ADD CONSTRAINT "lookbooks_looks_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lookbooks_looks_products" ADD CONSTRAINT "lookbooks_looks_products_editorial_image_id_media_id_fk" FOREIGN KEY ("editorial_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lookbooks_looks_products" ADD CONSTRAINT "lookbooks_looks_products_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."lookbooks_looks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lookbooks_looks" ADD CONSTRAINT "lookbooks_looks_model_image_id_media_id_fk" FOREIGN KEY ("model_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lookbooks_looks" ADD CONSTRAINT "lookbooks_looks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."lookbooks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lookbooks_looks_locales" ADD CONSTRAINT "lookbooks_looks_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."lookbooks_looks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lookbooks_asset_reviews" ADD CONSTRAINT "lookbooks_asset_reviews_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lookbooks_asset_reviews" ADD CONSTRAINT "lookbooks_asset_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lookbooks_asset_reviews" ADD CONSTRAINT "lookbooks_asset_reviews_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."lookbooks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "lookbooks" ADD CONSTRAINT "lookbooks_cover_id_media_id_fk" FOREIGN KEY ("cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lookbooks" ADD CONSTRAINT "lookbooks_source_lookbook_id_lookbooks_id_fk" FOREIGN KEY ("source_lookbook_id") REFERENCES "public"."lookbooks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "lookbooks_locales" ADD CONSTRAINT "lookbooks_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."lookbooks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_looks_products" ADD CONSTRAINT "_lookbooks_v_version_looks_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_looks_products" ADD CONSTRAINT "_lookbooks_v_version_looks_products_editorial_image_id_media_id_fk" FOREIGN KEY ("editorial_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_looks_products" ADD CONSTRAINT "_lookbooks_v_version_looks_products_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_lookbooks_v_version_looks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_looks" ADD CONSTRAINT "_lookbooks_v_version_looks_model_image_id_media_id_fk" FOREIGN KEY ("model_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_looks" ADD CONSTRAINT "_lookbooks_v_version_looks_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_lookbooks_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_looks_locales" ADD CONSTRAINT "_lookbooks_v_version_looks_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_lookbooks_v_version_looks"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_asset_reviews" ADD CONSTRAINT "_lookbooks_v_version_asset_reviews_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_asset_reviews" ADD CONSTRAINT "_lookbooks_v_version_asset_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_version_asset_reviews" ADD CONSTRAINT "_lookbooks_v_version_asset_reviews_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_lookbooks_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_lookbooks_v" ADD CONSTRAINT "_lookbooks_v_parent_id_lookbooks_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."lookbooks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_lookbooks_v" ADD CONSTRAINT "_lookbooks_v_version_cover_id_media_id_fk" FOREIGN KEY ("version_cover_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_lookbooks_v" ADD CONSTRAINT "_lookbooks_v_version_source_lookbook_id_lookbooks_id_fk" FOREIGN KEY ("version_source_lookbook_id") REFERENCES "public"."lookbooks"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_lookbooks_v_locales" ADD CONSTRAINT "_lookbooks_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_lookbooks_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_blocks_runway_lookbook_order_idx" ON "pages_blocks_runway_lookbook" USING btree ("_order");
  CREATE INDEX "pages_blocks_runway_lookbook_parent_id_idx" ON "pages_blocks_runway_lookbook" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_runway_lookbook_path_idx" ON "pages_blocks_runway_lookbook" USING btree ("_path");
  CREATE INDEX "pages_blocks_runway_lookbook_locale_idx" ON "pages_blocks_runway_lookbook" USING btree ("_locale");
  CREATE INDEX "pages_blocks_runway_lookbook_lookbook_idx" ON "pages_blocks_runway_lookbook" USING btree ("lookbook_id");
  CREATE INDEX "_pages_v_blocks_runway_lookbook_order_idx" ON "_pages_v_blocks_runway_lookbook" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_runway_lookbook_parent_id_idx" ON "_pages_v_blocks_runway_lookbook" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_runway_lookbook_path_idx" ON "_pages_v_blocks_runway_lookbook" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_runway_lookbook_locale_idx" ON "_pages_v_blocks_runway_lookbook" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_runway_lookbook_lookbook_idx" ON "_pages_v_blocks_runway_lookbook" USING btree ("lookbook_id");
  CREATE INDEX "lookbooks_looks_products_order_idx" ON "lookbooks_looks_products" USING btree ("_order");
  CREATE INDEX "lookbooks_looks_products_parent_id_idx" ON "lookbooks_looks_products" USING btree ("_parent_id");
  CREATE INDEX "lookbooks_looks_products_product_idx" ON "lookbooks_looks_products" USING btree ("product_id");
  CREATE INDEX "lookbooks_looks_products_editorial_image_idx" ON "lookbooks_looks_products" USING btree ("editorial_image_id");
  CREATE INDEX "lookbooks_looks_order_idx" ON "lookbooks_looks" USING btree ("_order");
  CREATE INDEX "lookbooks_looks_parent_id_idx" ON "lookbooks_looks" USING btree ("_parent_id");
  CREATE INDEX "lookbooks_looks_model_image_idx" ON "lookbooks_looks" USING btree ("model_image_id");
  CREATE UNIQUE INDEX "lookbooks_looks_locales_locale_parent_id_unique" ON "lookbooks_looks_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "lookbooks_asset_reviews_order_idx" ON "lookbooks_asset_reviews" USING btree ("_order");
  CREATE INDEX "lookbooks_asset_reviews_parent_id_idx" ON "lookbooks_asset_reviews" USING btree ("_parent_id");
  CREATE INDEX "lookbooks_asset_reviews_media_idx" ON "lookbooks_asset_reviews" USING btree ("media_id");
  CREATE INDEX "lookbooks_asset_reviews_reviewer_idx" ON "lookbooks_asset_reviews" USING btree ("reviewer_id");
  CREATE INDEX "lookbooks_cover_idx" ON "lookbooks" USING btree ("cover_id");
  CREATE INDEX "lookbooks_source_lookbook_idx" ON "lookbooks" USING btree ("source_lookbook_id");
  CREATE UNIQUE INDEX "lookbooks_slug_idx" ON "lookbooks" USING btree ("slug");
  CREATE INDEX "lookbooks_updated_at_idx" ON "lookbooks" USING btree ("updated_at");
  CREATE INDEX "lookbooks_created_at_idx" ON "lookbooks" USING btree ("created_at");
  CREATE INDEX "lookbooks__status_idx" ON "lookbooks" USING btree ("_status");
  CREATE UNIQUE INDEX "lookbooks_locales_locale_parent_id_unique" ON "lookbooks_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_lookbooks_v_version_looks_products_order_idx" ON "_lookbooks_v_version_looks_products" USING btree ("_order");
  CREATE INDEX "_lookbooks_v_version_looks_products_parent_id_idx" ON "_lookbooks_v_version_looks_products" USING btree ("_parent_id");
  CREATE INDEX "_lookbooks_v_version_looks_products_product_idx" ON "_lookbooks_v_version_looks_products" USING btree ("product_id");
  CREATE INDEX "_lookbooks_v_version_looks_products_editorial_image_idx" ON "_lookbooks_v_version_looks_products" USING btree ("editorial_image_id");
  CREATE INDEX "_lookbooks_v_version_looks_order_idx" ON "_lookbooks_v_version_looks" USING btree ("_order");
  CREATE INDEX "_lookbooks_v_version_looks_parent_id_idx" ON "_lookbooks_v_version_looks" USING btree ("_parent_id");
  CREATE INDEX "_lookbooks_v_version_looks_model_image_idx" ON "_lookbooks_v_version_looks" USING btree ("model_image_id");
  CREATE UNIQUE INDEX "_lookbooks_v_version_looks_locales_locale_parent_id_unique" ON "_lookbooks_v_version_looks_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_lookbooks_v_version_asset_reviews_order_idx" ON "_lookbooks_v_version_asset_reviews" USING btree ("_order");
  CREATE INDEX "_lookbooks_v_version_asset_reviews_parent_id_idx" ON "_lookbooks_v_version_asset_reviews" USING btree ("_parent_id");
  CREATE INDEX "_lookbooks_v_version_asset_reviews_media_idx" ON "_lookbooks_v_version_asset_reviews" USING btree ("media_id");
  CREATE INDEX "_lookbooks_v_version_asset_reviews_reviewer_idx" ON "_lookbooks_v_version_asset_reviews" USING btree ("reviewer_id");
  CREATE INDEX "_lookbooks_v_parent_idx" ON "_lookbooks_v" USING btree ("parent_id");
  CREATE INDEX "_lookbooks_v_version_version_cover_idx" ON "_lookbooks_v" USING btree ("version_cover_id");
  CREATE INDEX "_lookbooks_v_version_version_source_lookbook_idx" ON "_lookbooks_v" USING btree ("version_source_lookbook_id");
  CREATE INDEX "_lookbooks_v_version_version_slug_idx" ON "_lookbooks_v" USING btree ("version_slug");
  CREATE INDEX "_lookbooks_v_version_version_updated_at_idx" ON "_lookbooks_v" USING btree ("version_updated_at");
  CREATE INDEX "_lookbooks_v_version_version_created_at_idx" ON "_lookbooks_v" USING btree ("version_created_at");
  CREATE INDEX "_lookbooks_v_version_version__status_idx" ON "_lookbooks_v" USING btree ("version__status");
  CREATE INDEX "_lookbooks_v_created_at_idx" ON "_lookbooks_v" USING btree ("created_at");
  CREATE INDEX "_lookbooks_v_updated_at_idx" ON "_lookbooks_v" USING btree ("updated_at");
  CREATE INDEX "_lookbooks_v_snapshot_idx" ON "_lookbooks_v" USING btree ("snapshot");
  CREATE INDEX "_lookbooks_v_published_locale_idx" ON "_lookbooks_v" USING btree ("published_locale");
  CREATE INDEX "_lookbooks_v_latest_idx" ON "_lookbooks_v" USING btree ("latest");
  CREATE INDEX "_lookbooks_v_autosave_idx" ON "_lookbooks_v" USING btree ("autosave");
  CREATE UNIQUE INDEX "_lookbooks_v_locales_locale_parent_id_unique" ON "_lookbooks_v_locales" USING btree ("_locale","_parent_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_lookbooks_fk" FOREIGN KEY ("lookbooks_id") REFERENCES "public"."lookbooks"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_lookbooks_id_idx" ON "payload_locked_documents_rels" USING btree ("lookbooks_id");`);
}

export async function down({
  db,
  payload,
  req,
}: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pages_blocks_runway_lookbook" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_runway_lookbook" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lookbooks_looks_products" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lookbooks_looks" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lookbooks_looks_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lookbooks_asset_reviews" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lookbooks" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "lookbooks_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_lookbooks_v_version_looks_products" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_lookbooks_v_version_looks" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_lookbooks_v_version_looks_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_lookbooks_v_version_asset_reviews" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_lookbooks_v" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_lookbooks_v_locales" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "pages_blocks_runway_lookbook" CASCADE;
  DROP TABLE "_pages_v_blocks_runway_lookbook" CASCADE;
  DROP TABLE "lookbooks_looks_products" CASCADE;
  DROP TABLE "lookbooks_looks" CASCADE;
  DROP TABLE "lookbooks_looks_locales" CASCADE;
  DROP TABLE "lookbooks_asset_reviews" CASCADE;
  DROP TABLE "lookbooks" CASCADE;
  DROP TABLE "lookbooks_locales" CASCADE;
  DROP TABLE "_lookbooks_v_version_looks_products" CASCADE;
  DROP TABLE "_lookbooks_v_version_looks" CASCADE;
  DROP TABLE "_lookbooks_v_version_looks_locales" CASCADE;
  DROP TABLE "_lookbooks_v_version_asset_reviews" CASCADE;
  DROP TABLE "_lookbooks_v" CASCADE;
  DROP TABLE "_lookbooks_v_locales" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_lookbooks_fk";
  
  DROP INDEX "payload_locked_documents_rels_lookbooks_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "lookbooks_id";
  DROP TYPE "public"."enum_pages_blocks_runway_lookbook_presentation";
  DROP TYPE "public"."enum__pages_v_blocks_runway_lookbook_presentation";
  DROP TYPE "public"."enum_lookbooks_asset_reviews_decision";
  DROP TYPE "public"."enum_lookbooks_content_kind";
  DROP TYPE "public"."enum_lookbooks_theme";
  DROP TYPE "public"."enum_lookbooks_presentation_preset";
  DROP TYPE "public"."enum_lookbooks_status";
  DROP TYPE "public"."enum__lookbooks_v_version_asset_reviews_decision";
  DROP TYPE "public"."enum__lookbooks_v_version_content_kind";
  DROP TYPE "public"."enum__lookbooks_v_version_theme";
  DROP TYPE "public"."enum__lookbooks_v_version_presentation_preset";
  DROP TYPE "public"."enum__lookbooks_v_version_status";
  DROP TYPE "public"."enum__lookbooks_v_published_locale";`);
}
