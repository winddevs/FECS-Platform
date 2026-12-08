import { MigrateUpArgs, MigrateDownArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "pages_blocks_bi_bae_landing" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_subtitle" varchar,
  	"hero_cta_label" varchar,
  	"hero_cta_url" varchar,
  	"hero_primary_image_id" integer,
  	"hero_secondary_image_id" integer,
  	"new_arrivals_title" varchar,
  	"new_arrivals_view_all_label" varchar,
  	"new_arrivals_view_all_url" varchar,
  	"editorial_eyebrow" varchar,
  	"editorial_title" varchar,
  	"editorial_description" varchar,
  	"editorial_cta_label" varchar,
  	"editorial_cta_url" varchar,
  	"editorial_image_id" integer,
  	"selected_pieces_title" varchar,
  	"selected_pieces_cta_label" varchar,
  	"selected_pieces_cta_url" varchar,
  	"selected_pieces_explore_label" varchar,
  	"closing_eyebrow" varchar,
  	"closing_title" varchar,
  	"closing_text" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_bi_bae_landing" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"hero_eyebrow" varchar,
  	"hero_title" varchar,
  	"hero_subtitle" varchar,
  	"hero_cta_label" varchar,
  	"hero_cta_url" varchar,
  	"hero_primary_image_id" integer,
  	"hero_secondary_image_id" integer,
  	"new_arrivals_title" varchar,
  	"new_arrivals_view_all_label" varchar,
  	"new_arrivals_view_all_url" varchar,
  	"editorial_eyebrow" varchar,
  	"editorial_title" varchar,
  	"editorial_description" varchar,
  	"editorial_cta_label" varchar,
  	"editorial_cta_url" varchar,
  	"editorial_image_id" integer,
  	"selected_pieces_title" varchar,
  	"selected_pieces_cta_label" varchar,
  	"selected_pieces_cta_url" varchar,
  	"selected_pieces_explore_label" varchar,
  	"closing_eyebrow" varchar,
  	"closing_title" varchar,
  	"closing_text" varchar,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  ALTER TABLE "pages_blocks_bi_bae_landing" ADD CONSTRAINT "pages_blocks_bi_bae_landing_hero_primary_image_id_media_id_fk" FOREIGN KEY ("hero_primary_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_blocks_bi_bae_landing" ADD CONSTRAINT "pages_blocks_bi_bae_landing_hero_secondary_image_id_media_id_fk" FOREIGN KEY ("hero_secondary_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_blocks_bi_bae_landing" ADD CONSTRAINT "pages_blocks_bi_bae_landing_editorial_image_id_media_id_fk" FOREIGN KEY ("editorial_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_blocks_bi_bae_landing" ADD CONSTRAINT "pages_blocks_bi_bae_landing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_bi_bae_landing" ADD CONSTRAINT "_pages_v_blocks_bi_bae_landing_hero_primary_image_id_media_id_fk" FOREIGN KEY ("hero_primary_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_bi_bae_landing" ADD CONSTRAINT "_pages_v_blocks_bi_bae_landing_hero_secondary_image_id_media_id_fk" FOREIGN KEY ("hero_secondary_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_bi_bae_landing" ADD CONSTRAINT "_pages_v_blocks_bi_bae_landing_editorial_image_id_media_id_fk" FOREIGN KEY ("editorial_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_bi_bae_landing" ADD CONSTRAINT "_pages_v_blocks_bi_bae_landing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_blocks_bi_bae_landing_order_idx" ON "pages_blocks_bi_bae_landing" USING btree ("_order");
  CREATE INDEX "pages_blocks_bi_bae_landing_parent_id_idx" ON "pages_blocks_bi_bae_landing" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_bi_bae_landing_path_idx" ON "pages_blocks_bi_bae_landing" USING btree ("_path");
  CREATE INDEX "pages_blocks_bi_bae_landing_locale_idx" ON "pages_blocks_bi_bae_landing" USING btree ("_locale");
  CREATE INDEX "pages_blocks_bi_bae_landing_hero_hero_primary_image_idx" ON "pages_blocks_bi_bae_landing" USING btree ("hero_primary_image_id");
  CREATE INDEX "pages_blocks_bi_bae_landing_hero_hero_secondary_image_idx" ON "pages_blocks_bi_bae_landing" USING btree ("hero_secondary_image_id");
  CREATE INDEX "pages_blocks_bi_bae_landing_editorial_editorial_image_idx" ON "pages_blocks_bi_bae_landing" USING btree ("editorial_image_id");
  CREATE INDEX "_pages_v_blocks_bi_bae_landing_order_idx" ON "_pages_v_blocks_bi_bae_landing" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_bi_bae_landing_parent_id_idx" ON "_pages_v_blocks_bi_bae_landing" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_bi_bae_landing_path_idx" ON "_pages_v_blocks_bi_bae_landing" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_bi_bae_landing_locale_idx" ON "_pages_v_blocks_bi_bae_landing" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_bi_bae_landing_hero_hero_primary_image_idx" ON "_pages_v_blocks_bi_bae_landing" USING btree ("hero_primary_image_id");
  CREATE INDEX "_pages_v_blocks_bi_bae_landing_hero_hero_secondary_image_idx" ON "_pages_v_blocks_bi_bae_landing" USING btree ("hero_secondary_image_id");
  CREATE INDEX "_pages_v_blocks_bi_bae_landing_editorial_editorial_image_idx" ON "_pages_v_blocks_bi_bae_landing" USING btree ("editorial_image_id");`);
}

export async function down({
  db,
  payload,
  req,
}: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "pages_blocks_bi_bae_landing" CASCADE;
  DROP TABLE "_pages_v_blocks_bi_bae_landing" CASCADE;`);
}
