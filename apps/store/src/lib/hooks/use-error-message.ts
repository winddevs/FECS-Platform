"use client";

import { getErrorCode } from "@lib/util/medusa-error";
import { useTranslations } from "next-intl";

/**
 * Returns a function that turns any caught error into a customer-facing
 * sentence in the current language (`errors.<code>`). Raw error messages are
 * English and may come from the backend, so they are never shown.
 */
export const useErrorMessage = (): ((error: unknown) => string) => {
  const t = useTranslations("errors");
  return (error: unknown) => t(getErrorCode(error));
};
