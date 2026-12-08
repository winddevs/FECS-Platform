import { MigrateDownArgs, MigrateUpArgs, sql } from "@payloadcms/db-postgres";

/**
 * Replaces the English fallback copy that the initial BiBae landing seed wrote
 * into the Vietnamese locale. Each value is matched exactly so editor changes
 * made after seeding are preserved. Both published rows and version rows are
 * updated because Payload reads the version table for drafts and republishing.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "pages_blocks_bi_bae_landing"
    SET
      "editorial_eyebrow" = CASE
        WHEN "editorial_eyebrow" = 'THE STYLING EDIT / 01'
        THEN 'GÓC PHỐI ĐỒ / 01'
        ELSE "editorial_eyebrow"
      END,
      "editorial_title" = CASE
        WHEN "editorial_title" = E'Everyday,\\nreconsidered.'
        THEN E'Mỗi ngày,\\nđược nâng niu.'
        ELSE "editorial_title"
      END,
      "selected_pieces_title" = CASE
        WHEN "selected_pieces_title" = 'Selected pieces'
        THEN 'Thiết kế tuyển chọn'
        ELSE "selected_pieces_title"
      END,
      "selected_pieces_cta_label" = CASE
        WHEN "selected_pieces_cta_label" = 'Shop the look'
        THEN 'Mua theo Look'
        ELSE "selected_pieces_cta_label"
      END,
      "closing_title" = CASE
        WHEN "closing_title" = 'Designed for everyday living.'
        THEN 'Thiết kế cho cuộc sống thường ngày.'
        ELSE "closing_title"
      END
    WHERE "_locale" = 'vi';

    UPDATE "_pages_v_blocks_bi_bae_landing"
    SET
      "editorial_eyebrow" = CASE
        WHEN "editorial_eyebrow" = 'THE STYLING EDIT / 01'
        THEN 'GÓC PHỐI ĐỒ / 01'
        ELSE "editorial_eyebrow"
      END,
      "editorial_title" = CASE
        WHEN "editorial_title" = E'Everyday,\\nreconsidered.'
        THEN E'Mỗi ngày,\\nđược nâng niu.'
        ELSE "editorial_title"
      END,
      "selected_pieces_title" = CASE
        WHEN "selected_pieces_title" = 'Selected pieces'
        THEN 'Thiết kế tuyển chọn'
        ELSE "selected_pieces_title"
      END,
      "selected_pieces_cta_label" = CASE
        WHEN "selected_pieces_cta_label" = 'Shop the look'
        THEN 'Mua theo Look'
        ELSE "selected_pieces_cta_label"
      END,
      "closing_title" = CASE
        WHEN "closing_title" = 'Designed for everyday living.'
        THEN 'Thiết kế cho cuộc sống thường ngày.'
        ELSE "closing_title"
      END
    WHERE "_locale" = 'vi';
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "pages_blocks_bi_bae_landing"
    SET
      "editorial_eyebrow" = CASE
        WHEN "editorial_eyebrow" = 'GÓC PHỐI ĐỒ / 01'
        THEN 'THE STYLING EDIT / 01'
        ELSE "editorial_eyebrow"
      END,
      "editorial_title" = CASE
        WHEN "editorial_title" = E'Mỗi ngày,\\nđược nâng niu.'
        THEN E'Everyday,\\nreconsidered.'
        ELSE "editorial_title"
      END,
      "selected_pieces_title" = CASE
        WHEN "selected_pieces_title" = 'Thiết kế tuyển chọn'
        THEN 'Selected pieces'
        ELSE "selected_pieces_title"
      END,
      "selected_pieces_cta_label" = CASE
        WHEN "selected_pieces_cta_label" = 'Mua theo Look'
        THEN 'Shop the look'
        ELSE "selected_pieces_cta_label"
      END,
      "closing_title" = CASE
        WHEN "closing_title" = 'Thiết kế cho cuộc sống thường ngày.'
        THEN 'Designed for everyday living.'
        ELSE "closing_title"
      END
    WHERE "_locale" = 'vi';

    UPDATE "_pages_v_blocks_bi_bae_landing"
    SET
      "editorial_eyebrow" = CASE
        WHEN "editorial_eyebrow" = 'GÓC PHỐI ĐỒ / 01'
        THEN 'THE STYLING EDIT / 01'
        ELSE "editorial_eyebrow"
      END,
      "editorial_title" = CASE
        WHEN "editorial_title" = E'Mỗi ngày,\\nđược nâng niu.'
        THEN E'Everyday,\\nreconsidered.'
        ELSE "editorial_title"
      END,
      "selected_pieces_title" = CASE
        WHEN "selected_pieces_title" = 'Thiết kế tuyển chọn'
        THEN 'Selected pieces'
        ELSE "selected_pieces_title"
      END,
      "selected_pieces_cta_label" = CASE
        WHEN "selected_pieces_cta_label" = 'Mua theo Look'
        THEN 'Shop the look'
        ELSE "selected_pieces_cta_label"
      END,
      "closing_title" = CASE
        WHEN "closing_title" = 'Thiết kế cho cuộc sống thường ngày.'
        THEN 'Designed for everyday living.'
        ELSE "closing_title"
      END
    WHERE "_locale" = 'vi';
  `);
}
