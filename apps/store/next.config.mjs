import { withPayload } from "@payloadcms/next/withPayload";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const r2Hostname = process.env.NEXT_PUBLIC_R2_HOSTNAME;

/**
 * Allow next/image to load files from a public file URL
 * (e.g. https://cdn.example.com or http://localhost:9000/my-bucket).
 */
const getRemotePattern = (fileURL) => {
  if (!fileURL) {
    return null;
  }
  try {
    const { protocol, hostname, port } = new URL(fileURL);
    return {
      protocol: protocol.replace(":", ""),
      hostname,
      ...(port ? { port } : {}),
    };
  } catch {
    return null;
  }
};
// CMS media (Payload): S3_FILE_URL. Product photos added in Medusa Admin come from
// the Medusa file module and may live on another host: MEDUSA_FILE_URL.
const fileRemotePatterns = [
  getRemotePattern(process.env.S3_FILE_URL),
  getRemotePattern(process.env.MEDUSA_FILE_URL),
  // Product photos bundled with the storefront (seeded BIBAE catalogue).
  getRemotePattern(process.env.NEXT_PUBLIC_BASE_URL),
  getRemotePattern(process.env.STOREFRONT_URL),
].filter(Boolean);

/**
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  // Docker image build only (infra/docker/store.Dockerfile sets NEXT_OUTPUT).
  // Normal builds, dev and CI are unchanged. The tracing root is the monorepo
  // root so workspace packages end up in the standalone output.
  ...(process.env.NEXT_OUTPUT === "standalone"
    ? {
        output: "standalone",
        outputFileTracingRoot: new URL("../../", import.meta.url).pathname,
      }
    : {}),
  // Do not advertise the framework on every response.
  poweredByHeader: false,
  // Keep the Redis client out of the bundle (native sockets, not bundlable).
  serverExternalPackages: ["ioredis"],
  // Baseline headers. A Content-Security-Policy is deliberately not set here:
  // Stripe and inline theme scripts need a tested allow-list first.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // SAMEORIGIN keeps the Payload live preview (same-origin iframe) working.
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  cacheComponents: true,
  // Production builds prerender through an SSH tunnel to the backend. Some
  // category/account pages need more than the 60s default on emulated CPUs.
  staticPageGenerationTimeout: 180,
  // Docker builds on an emulated CPU (amd64 on Apple Silicon without Rosetta) crash
  // with a segmentation fault when many workers prerender at once. The Dockerfile
  // sets NEXT_BUILD_CPUS to a small number. Unset: Next picks its own default.
  ...(process.env.NEXT_BUILD_CPUS
    ? { experimental: { cpus: Number(process.env.NEXT_BUILD_CPUS) } }
    : {}),
  transpilePackages: ["@ecommerce/medusa"],
  turbopack: {
    root: new URL("../../", import.meta.url).pathname,
  },
  reactStrictMode: true,
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  typescript: {
    // Strict by default. infra/docker/store.Dockerfile sets
    // NEXT_IGNORE_TYPE_ERRORS=true: the storefront has ~150 known type errors
    // (mostly Medusa SDK type drift) that do not stop it from running. Remove
    // that line from the Dockerfile once they are fixed.
    ignoreBuildErrors: process.env.NEXT_IGNORE_TYPE_ERRORS === "true",
  },
  images: {
    // Local Docker test stacks serve MinIO on localhost. The container cannot
    // fetch that URL through the Next optimizer (localhost is the container
    // itself), so local-only stacks may bypass optimization and let the
    // browser load the already-public derivative directly. Production never
    // sets this flag.
    unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === "true",
    // Keep every explicit <Image quality> valid. PayloadImage uses imgproxy in
    // production (which has its own quality config), but these values also apply
    // when the Next.js optimizer is the fallback.
    qualities: [50, 75, 80, 90, 95, 100],
    // Media file names are unique and never overwritten, so a resized copy
    // can be kept for 31 days instead of the 4 hour default.
    minimumCacheTTL: 2_678_400,
    // Dev only: lets next/image fetch from a MinIO container on localhost.
    // Keep this off in production (SSRF protection).
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
      },
      {
        protocol: "https",
        hostname: "medusa-public-images.s3.eu-west-1.amazonaws.com",
      },
      {
        protocol: "https",
        hostname: "medusa-server-testing.s3.amazonaws.com",
      },
      {
        protocol: "https",
        hostname: "medusa-server-testing.s3.us-east-1.amazonaws.com",
      },
      ...fileRemotePatterns,
      ...(r2Hostname
        ? [
            {
              protocol: "https",
              hostname: r2Hostname,
            },
          ]
        : []),
    ],
  },
};

// Export the config with Payload integration
export default withPayload(withNextIntl(nextConfig), {
  devBundleServerPackages: false,
});
