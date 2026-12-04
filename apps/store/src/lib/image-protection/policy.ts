export const PROTECTED_RASTER_IMAGE =
  /^image\/(jpe?g|png|webp|avif|heic|heif|tiff|bmp)$/i;

export class UnsupportedMediaProtectionError extends Error {
  constructor(mimeType: string) {
    super(
      `Image protection is enabled and does not protect ${mimeType}. ` +
        "GIF, SVG and video need a dedicated pipeline. Convert the file to a " +
        "supported raster image, or set IMAGE_PROTECTION_ALLOW_UNPROTECTED=true " +
        "to explicitly accept the legacy pass-through behaviour."
    );
    this.name = "UnsupportedMediaProtectionError";
  }
}

export const isProtectedRasterImage = (mimeType: string): boolean =>
  PROTECTED_RASTER_IMAGE.test(mimeType);

export const assertMediaCanBeStored = ({
  protectionEnabled,
  allowUnprotected,
  mimeType,
}: {
  protectionEnabled: boolean;
  allowUnprotected: boolean;
  mimeType: string;
}): void => {
  if (
    !protectionEnabled ||
    allowUnprotected ||
    isProtectedRasterImage(mimeType)
  ) {
    return;
  }
  throw new UnsupportedMediaProtectionError(mimeType);
};
