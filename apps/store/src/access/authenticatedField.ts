import type { FieldAccess } from "payload";

/** Field-level variant of `authenticated` for admin-only response properties. */
export const authenticatedField: FieldAccess = ({ req: { user } }) =>
  Boolean(user);
