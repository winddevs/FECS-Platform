import { existsSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const SAFE_SEED_FILENAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,179}$/;
const SEED_URL_HOST = "bibae-seed.local";

export const defaultSeedMediaRoot = (): string =>
  resolve(
    process.env.BIBAE_SEED_MEDIA_DIR ??
      join(process.cwd(), "seed-assets", "in-between")
  );

type SeedImageSource = {
  metadata?: Record<string, unknown> | null;
  url?: string | null;
  root?: string;
};

const registeredSeedPath = (
  candidate: unknown,
  root: string
): string | null => {
  if (typeof candidate !== "string" || !candidate) {
    return null;
  }
  const normalized = candidate.replaceAll("\\", "/");
  if (normalized.split("/").some((part) => part === "." || part === "..")) {
    return null;
  }
  const filename = basename(normalized);
  if (!SAFE_SEED_FILENAME.test(filename)) {
    return null;
  }

  const trustedRoot = resolve(root);
  const candidatePath = resolve(trustedRoot, filename);
  if (dirname(candidatePath) !== trustedRoot || !existsSync(candidatePath)) {
    return null;
  }

  const realRoot = realpathSync(trustedRoot);
  const realPath = realpathSync(candidatePath);
  if (dirname(realPath) !== realRoot || !statSync(realPath).isFile()) {
    return null;
  }
  return realPath;
};

/**
 * Resolves a seed image to a file inside the trusted seed directory.
 * Metadata never supplies a path to read; it can only name a registered file.
 */
export const resolveSeedImagePath = ({
  metadata,
  url,
  root = defaultSeedMediaRoot(),
}: SeedImageSource): string | null => {
  const direct =
    registeredSeedPath(metadata?.seed_image_file, root) ??
    registeredSeedPath(metadata?.seed_image_path, root);
  if (direct) {
    return direct;
  }

  const fromUrl = url ? seedImageFilenameFromUrl(url) : null;
  return fromUrl ? registeredSeedPath(fromUrl, root) : null;
};

/**
 * Recognizes the two seed URL forms without making a network request.
 *
 * - old public store URLs: /products/in-between/<file>
 * - current seed placeholder: https://bibae-seed.local/in-between/<file>
 */
export const seedImageFilenameFromUrl = (value: string): string | null => {
  const rawPath = value.split(/[?#]/)[0]?.replaceAll("\\", "/") ?? "";
  if (rawPath.split("/").some((part) => part === "." || part === "..")) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(value, `https://${SEED_URL_HOST}`);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }

  let segments: string[];
  try {
    segments = parsed.pathname
      .split("/")
      .filter(Boolean)
      .map((part) => decodeURIComponent(part));
  } catch {
    return null;
  }
  if (
    segments.some(
      (part) =>
        part === "." ||
        part === ".." ||
        part.includes("/") ||
        part.includes("\\") ||
        !SAFE_SEED_FILENAME.test(part)
    )
  ) {
    return null;
  }

  const filename = segments[segments.length - 1];
  if (!filename) {
    return null;
  }
  if (
    segments.length === 3 &&
    segments[0] === "products" &&
    segments[1] === "in-between"
  ) {
    return filename;
  }
  if (
    segments.length === 2 &&
    segments[0] === "in-between" &&
    parsed.hostname === SEED_URL_HOST
  ) {
    return filename;
  }
  return null;
};
