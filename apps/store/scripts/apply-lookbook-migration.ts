import "dotenv/config";
import config from "@payload-config";
import { getPayload } from "payload";

import { up } from "../src/migrations/20261206_100412_lookbook_studio";

const payload = await getPayload({ config });
const db =
  (payload.db as unknown as { drizzle?: unknown }).drizzle ?? payload.db;
await up({ db: db as never, payload, req: {} as never });
await payload.db.pool.query(
  "INSERT INTO payload_migrations (name, batch) SELECT '20261206_100412_lookbook_studio', 1 WHERE NOT EXISTS (SELECT 1 FROM payload_migrations WHERE name = '20261206_100412_lookbook_studio')"
);
console.log("lookbook_studio migration applied");
process.exit(0);
