import { inflateRawSync } from "node:zlib";

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const MAX_EOCD_SEARCH = 65_557;

const findEndOfCentralDirectory = (archive: Buffer): number => {
  const start = Math.max(0, archive.length - MAX_EOCD_SEARCH);
  for (let offset = archive.length - 22; offset >= start; offset -= 1) {
    if (archive.readUInt32LE(offset) === EOCD_SIGNATURE) {
      return offset;
    }
  }
  throw new Error("Invalid XLSX: central directory not found");
};

/**
 * Minimal ZIP reader for Google Sheets XLSX exports.
 *
 * The export is a normal ZIP with deflated entries and no ZIP64 extensions.
 * Keeping the reader here avoids adding a large spreadsheet dependency to the
 * Medusa production image.
 */
export const readZipEntries = (archive: Buffer): Map<string, Buffer> => {
  if (archive.length < 22) {
    throw new Error("Invalid XLSX: file is too small");
  }
  const eocd = findEndOfCentralDirectory(archive);
  const entryCount = archive.readUInt16LE(eocd + 10);
  const centralOffset = archive.readUInt32LE(eocd + 16);
  const entries = new Map<string, Buffer>();
  let offset = centralOffset;

  for (let index = 0; index < entryCount; index += 1) {
    if (archive.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
      throw new Error("Invalid XLSX: bad central directory entry");
    }
    const method = archive.readUInt16LE(offset + 10);
    const compressedSize = archive.readUInt32LE(offset + 20);
    const nameLength = archive.readUInt16LE(offset + 28);
    const extraLength = archive.readUInt16LE(offset + 30);
    const commentLength = archive.readUInt16LE(offset + 32);
    const localOffset = archive.readUInt32LE(offset + 42);
    const name = archive
      .subarray(offset + 46, offset + 46 + nameLength)
      .toString("utf8");

    if (archive.readUInt32LE(localOffset) !== LOCAL_SIGNATURE) {
      throw new Error(`Invalid XLSX: bad local header for ${name}`);
    }
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const localExtraLength = archive.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = archive.subarray(dataStart, dataStart + compressedSize);
    let data: Buffer;
    if (method === 0) {
      data = Buffer.from(compressed);
    } else if (method === 8) {
      data = inflateRawSync(compressed);
    } else {
      throw new Error(`Unsupported XLSX compression method ${method}`);
    }
    entries.set(name, data);
    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
};
