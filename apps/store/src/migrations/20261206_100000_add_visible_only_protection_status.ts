import type { MigrateDownArgs, MigrateUpArgs } from "@payloadcms/db-postgres";

/**
 * Adds the `visible_only` media protection state.
 *
 * PostgreSQL cannot add an enum value inside the transaction Payload wraps
 * around migrations, so this statement uses the adapter's own pool. It is
 * idempotent; the down migration intentionally leaves the value in place.
 */
export async function up({ payload }: MigrateUpArgs): Promise<void> {
  await payload.db.pool.query(
    `ALTER TYPE "public"."enum_media_protection_status" ADD VALUE IF NOT EXISTS 'visible_only'`
  );
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // PostgreSQL does not support removing a single enum value safely.
}
