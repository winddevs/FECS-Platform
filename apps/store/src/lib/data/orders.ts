"use server";

import { sdk } from "@lib/config";
import { LIMITS, isSafeToken, readText } from "@lib/util/form-input";
import medusaError, { AppError, getErrorCode } from "@lib/util/medusa-error";
import { HttpTypes } from "@medusajs/types";
import { getTranslations } from "next-intl/server";

import { getAuthHeaders, getCacheOptions } from "./cookies";

/** Result for a failed transfer call: a sentence in the current language. */
const transferFailure = async (err: unknown) => {
  const t = await getTranslations("errors");
  return { success: false, error: t(getErrorCode(err)), order: null };
};

export const retrieveOrder = async (id: string) => {
  // `id` comes from the URL and is placed in the backend request path.
  if (!isSafeToken(id, LIMITS.idToken)) {
    throw new AppError("Order not found", "notFound");
  }

  const headers = {
    ...(await getAuthHeaders()),
  };

  const next = {
    ...(await getCacheOptions("orders")),
  };

  return sdk.client
    .fetch<HttpTypes.StoreOrderResponse>(`/store/orders/${id}`, {
      method: "GET",
      query: {
        fields:
          "*payment_collections.payments,*items,*items.metadata,*items.variant,*items.product",
      },
      headers,
      next,
      cache: "force-cache",
    })
    .then(({ order }) => order)
    .catch((err) => medusaError(err));
};

export const listOrders = async (
  limit: number = 10,
  offset: number = 0,
  filters?: Record<string, any>
) => {
  const headers = {
    ...(await getAuthHeaders()),
  };

  const next = {
    ...(await getCacheOptions("orders")),
  };

  return sdk.client
    .fetch<HttpTypes.StoreOrderListResponse>(`/store/orders`, {
      method: "GET",
      query: {
        limit,
        offset,
        order: "-created_at",
        fields: "*items,+items.metadata,*items.variant,*items.product",
        ...filters,
      },
      headers,
      next,
      cache: "force-cache",
    })
    .then(({ orders }) => orders)
    .catch((err) => medusaError(err));
};

export const createTransferRequest = async (
  state: {
    success: boolean;
    error: string | null;
    order: HttpTypes.StoreOrder | null;
  },
  formData: FormData
): Promise<{
  success: boolean;
  error: string | null;
  order: HttpTypes.StoreOrder | null;
}> => {
  const id = readText(formData, "order_id", LIMITS.idToken);

  // The id is placed in the request path, so only plain tokens pass.
  if (!isSafeToken(id, LIMITS.idToken)) {
    return { success: false, error: "Order ID is required", order: null };
  }

  const headers = await getAuthHeaders();

  return await sdk.store.order
    .requestTransfer(
      id,
      {},
      {
        fields: "id, email",
      },
      headers
    )
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch(transferFailure);
};

export const acceptTransferRequest = async (id: string, token: string) => {
  const headers = await getAuthHeaders();

  return await sdk.store.order
    .acceptTransfer(id, { token }, {}, headers)
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch(transferFailure);
};

export const declineTransferRequest = async (id: string, token: string) => {
  const headers = await getAuthHeaders();

  return await sdk.store.order
    .declineTransfer(id, { token }, {}, headers)
    .then(({ order }) => ({ success: true, error: null, order }))
    .catch(transferFailure);
};
