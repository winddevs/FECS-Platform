import "dotenv/config";
import config from "@payload-config";
import { getPayload } from "payload";

const payload = await getPayload({ config });
const email = "lookbook-qa@local.test";
const existing = await payload.find({
  collection: "users",
  where: { email: { equals: email } },
  limit: 1,
  overrideAccess: true,
});
if (existing.docs[0]) {
  await payload.delete({
    collection: "users",
    id: existing.docs[0].id,
    overrideAccess: true,
  });
  console.log("deleted", email);
} else {
  const user = await payload.create({
    collection: "users",
    overrideAccess: true,
    data: {
      email,
      password: "LookbookLocal!2026",
      name: "Lookbook QA",
      roles: ["admin"],
      enableAPIKey: true,
      apiKey: "lookbook-local-qa-key-0123456789abcdef",
    },
  });
  console.log("created", email, "id", user.id);
}
process.exit(0);
