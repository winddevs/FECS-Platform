import { formBuilderPlugin } from "@payloadcms/plugin-form-builder";
import { nestedDocsPlugin } from "@payloadcms/plugin-nested-docs";
import { redirectsPlugin } from "@payloadcms/plugin-redirects";
import { searchPlugin } from "@payloadcms/plugin-search";
import { seoPlugin } from "@payloadcms/plugin-seo";
import { GenerateTitle, GenerateURL } from "@payloadcms/plugin-seo/types";
import {
  FixedToolbarFeature,
  HeadingFeature,
  lexicalEditor,
} from "@payloadcms/richtext-lexical";
import { s3Storage } from "@payloadcms/storage-s3";
import { Plugin } from "payload";

import { requireCaptcha } from "@/hooks/requireCaptcha";
import { revalidateRedirects } from "@/hooks/revalidateRedirects";
import {
  ORIGINAL_MEDIA_PREFIX,
  PUBLIC_MEDIA_PREFIX,
} from "@/lib/image-protection/config";
import { requiresSeparateOriginalBucket } from "@/lib/image-protection/storage";
import { Page, Post } from "@/payload-types";
import { translateAdminLabels } from "@/plugins/translateAdminLabels";
import { beforeSyncWithSearch } from "@/search/beforeSync";
import { searchFields } from "@/search/fieldOverrides";
import { getServerSideURL } from "@/utilities/getURL";

const generateTitle: GenerateTitle<Post | Page> = ({ doc }) => {
  return doc?.title
    ? `${doc.title} | Ecommerce for poweful digital solutions`
    : "Ecommerce for poweful digital solutions";
};

const generateURL: GenerateURL<Post | Page> = ({ doc }) => {
  const url = getServerSideURL();

  return doc?.slug ? `${url}/${doc.slug}` : url;
};

const prefix = ORIGINAL_MEDIA_PREFIX;
const blockClientUploads = requiresSeparateOriginalBucket();

export const plugins: Plugin[] = [
  redirectsPlugin({
    collections: ["pages", "posts"],
    overrides: {
      // @ts-expect-error - This is a valid override, mapped fields don't resolve to the same type
      fields: ({ defaultFields }) => {
        return defaultFields.map((field) => {
          if ("name" in field && field.name === "from") {
            return {
              ...field,
              admin: {
                description:
                  "You will need to rebuild the website when changing this field.",
              },
            };
          }
          return field;
        });
      },
      hooks: {
        afterChange: [revalidateRedirects],
      },
    },
  }),
  nestedDocsPlugin({
    collections: ["categories"],
    generateURL: (docs) => docs.reduce((url, doc) => `${url}/${doc.slug}`, ""),
  }),
  seoPlugin({
    generateTitle,
    generateURL,
  }),
  formBuilderPlugin({
    fields: {
      payment: false,
    },
    formSubmissionOverrides: {
      hooks: {
        beforeOperation: [requireCaptcha],
      },
    },
    formOverrides: {
      fields: ({ defaultFields }) => {
        return defaultFields.map((field) => {
          if ("name" in field && field.name === "confirmationMessage") {
            return {
              ...field,
              editor: lexicalEditor({
                features: ({ rootFeatures }) => {
                  return [
                    ...rootFeatures,
                    FixedToolbarFeature(),
                    HeadingFeature({
                      enabledHeadingSizes: ["h1", "h2", "h3", "h4"],
                    }),
                  ];
                },
              }),
            };
          }
          return field;
        });
      },
    },
  }),
  searchPlugin({
    collections: ["posts"],
    beforeSync: beforeSyncWithSearch,
    searchOverrides: {
      fields: ({ defaultFields }) => {
        return [...defaultFields, ...searchFields];
      },
    },
  }),
  // MinIO (or any S3-compatible server). Files go straight from the browser to
  // the bucket through presigned URLs, so large videos never pass through the
  // Next.js server. The bucket needs a CORS rule for the admin origin.
  s3Storage({
    clientUploads: !blockClientUploads,
    collections: {
      media: {
        disablePayloadAccessControl: true,
        prefix,
        // The file name goes into a URL path, so spaces and non-Latin letters
        // (e.g. "áo thun.png") must be encoded.
        generateFileURL: ({ filename }: { filename: string }) => {
          return `${process.env.S3_FILE_URL}/${PUBLIC_MEDIA_PREFIX}/${encodeURIComponent(filename)}`;
        },
      },
    },
    bucket: process.env.S3_ORIGINALS_BUCKET || process.env.S3_BUCKET!,
    config: {
      endpoint: process.env.S3_ENDPOINT!,
      region: process.env.S3_REGION || "auto",
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID!,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY!,
      },
      forcePathStyle: true,
    },
  }),
  // Keep last: it translates labels of the collections added by the plugins above.
  translateAdminLabels,
];
