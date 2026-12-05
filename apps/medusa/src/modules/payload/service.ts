import { MedusaError } from "@medusajs/framework/utils";
import qs from "qs";

import {
  isAllowedMediaFetchUrl,
  mediaFetchMaxBytes,
  mediaFetchTimeoutMs,
  readResponseBytesWithLimit,
} from "../../lib/media/remote-media";
import {
  PayloadModuleOptions,
  PayloadCollectionItem,
  PayloadUpsertData,
  PayloadQueryOptions,
  PayloadBulkResult,
  PayloadApiResponse,
  PayloadItemResult,
} from "./types";

type InjectedDependencies = {};

export default class PayloadModuleService {
  private baseUrl: string;
  private headers: Record<string, string>;
  private defaultOptions: Record<string, any> = {
    is_from_medusa: true,
  };

  constructor(container: InjectedDependencies, options: PayloadModuleOptions) {
    this.validateOptions(options);
    this.baseUrl = `${options.serverUrl}/api`;

    // Set up authentication headers
    this.headers = {
      "Content-Type": "application/json",
      Authorization: `${options.userCollection || "users"} API-Key ${options.apiKey}`,
    };
  }

  /**
   * Validates the module options
   */
  validateOptions(options: Record<any, any>): void | never {
    if (!options.serverUrl) {
      throw new MedusaError(
        MedusaError.Types.INVALID_ARGUMENT,
        "Payload server URL is required"
      );
    }

    if (!options.apiKey) {
      throw new MedusaError(
        MedusaError.Types.INVALID_ARGUMENT,
        "Payload API key is required"
      );
    }
  }

  /**
   * Makes HTTP requests to Payload CMS
   */
  private async makeRequest<T = any>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;

    try {
      const response = await fetch(url, {
        ...options,
        headers: {
          ...this.headers,
          ...options.headers,
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new MedusaError(
          MedusaError.Types.UNEXPECTED_STATE,
          `Payload API error: ${response.status} ${response.statusText}. ${
            errorData.message || ""
          }`
        );
      }

      return await response.json();
    } catch (error) {
      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        `Failed to communicate with Payload CMS: ${JSON.stringify(error)}`
      );
    }
  }

  /**
   * Creates a new record in a Payload collection
   */
  async create<T extends PayloadCollectionItem = PayloadCollectionItem>(
    collection: string,
    data: PayloadUpsertData,
    options: PayloadQueryOptions = {}
  ): Promise<PayloadItemResult<T>> {
    const stringifiedQuery = qs.stringify(
      {
        ...options,
        ...this.defaultOptions,
      },
      {
        addQueryPrefix: true,
      }
    );
    const endpoint = `/${collection}/${stringifiedQuery}`;

    const result = await this.makeRequest<PayloadItemResult<T>>(endpoint, {
      method: "POST",
      body: JSON.stringify(data),
    });
    return result;
  }

  /**
   * Updates multiple records in a Payload collection
   */
  async update<T extends PayloadCollectionItem = PayloadCollectionItem>(
    collection: string,
    data: PayloadUpsertData,
    options: PayloadQueryOptions = {}
  ): Promise<PayloadItemResult<T>> {
    const stringifiedQuery = qs.stringify(
      {
        ...options,
        ...this.defaultOptions,
      },
      {
        addQueryPrefix: true,
      }
    );
    const endpoint = `/${collection}/${stringifiedQuery}`;

    const result = await this.makeRequest<PayloadItemResult<T>>(endpoint, {
      method: "PATCH",
      body: JSON.stringify(data),
    });

    return result;
  }

  /**
   * Deletes multiple records from a Payload collection
   */
  async delete(
    collection: string,
    options: PayloadQueryOptions = {}
  ): Promise<PayloadApiResponse> {
    const stringifiedQuery = qs.stringify(
      {
        ...options,
        ...this.defaultOptions,
      },
      {
        addQueryPrefix: true,
      }
    );
    const endpoint = `/${collection}/${stringifiedQuery}`;

    const result = await this.makeRequest<PayloadApiResponse>(endpoint, {
      method: "DELETE",
    });

    return result;
  }

  async find(
    collection: string,
    options: PayloadQueryOptions = {}
  ): Promise<PayloadBulkResult<PayloadCollectionItem>> {
    const stringifiedQuery = qs.stringify(
      {
        ...options,
        ...this.defaultOptions,
      },
      {
        addQueryPrefix: true,
      }
    );
    const endpoint = `/${collection}${stringifiedQuery}`;

    const result =
      await this.makeRequest<PayloadBulkResult<PayloadCollectionItem>>(
        endpoint
      );

    return result;
  }

  async uploadBuffer(
    buffer: Buffer,
    filename: string,
    mimeType: string
  ): Promise<{ doc: { id: number; url: string } }> {
    const blob = new Blob([new Uint8Array(buffer)], {
      type: mimeType || "application/octet-stream",
    });
    const formData = new FormData();
    formData.append("file", blob, filename);

    const url = `${this.baseUrl}/media?is_from_medusa=true`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: this.headers.Authorization,
      },
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        `Payload media upload failed: ${response.status}. ${
          errorData.message || ""
        }`
      );
    }

    return response.json();
  }

  async uploadFile(
    fileUrl: string,
    filename?: string
  ): Promise<{ doc: { id: number; url: string } }> {
    if (!isAllowedMediaFetchUrl(fileUrl)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Media URL is not an allowed source"
      );
    }

    const downloadResponse = await fetch(fileUrl, {
      redirect: "manual",
      signal: AbortSignal.timeout(mediaFetchTimeoutMs()),
    });

    if (downloadResponse.status >= 300 && downloadResponse.status < 400) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Media URL redirects are not allowed"
      );
    }
    if (!downloadResponse.ok) {
      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        `Failed to download file from ${fileUrl}: ${downloadResponse.statusText}`
      );
    }

    const bytes = await readResponseBytesWithLimit(
      downloadResponse,
      mediaFetchMaxBytes()
    );
    const mimeType =
      downloadResponse.headers.get("content-type")?.split(";")[0]?.trim() ||
      "image/jpeg";
    let rawName = "";
    try {
      rawName = new URL(fileUrl).pathname.split("/").pop() ?? "";
      rawName = decodeURIComponent(rawName);
    } catch {
      // Keep the fallback name when the URL has a malformed escape.
    }
    const name = (filename || rawName || `image-${Date.now()}`).slice(0, 255);

    return this.uploadBuffer(bytes, name, mimeType);
  }

  async list(filter: { product_id: string | string[] }) {
    const collection = filter.product_id ? "products" : "unknown";
    const ids = Array.isArray(filter.product_id)
      ? filter.product_id
      : [filter.product_id];
    const result = await this.find(collection, {
      where: {
        medusa_id: {
          in: ids.join(","),
        },
      },
      depth: 2,
    });

    return result.docs.map((doc) => ({
      ...doc,
      product_id: doc.medusa_id,
    }));
  }
}
