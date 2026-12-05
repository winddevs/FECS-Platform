import { posix } from "node:path";

import { readZipEntries } from "./xlsx";

export type WorkbookImage = {
  column: number;
  row: number;
  extension: string;
  data: Buffer;
};

type Relationship = {
  type: string;
  target: string;
};

const decodeXml = (value: string): string =>
  value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");

const attribute = (tag: string, name: string): string | null => {
  const match = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return match ? decodeXml(match[1]) : null;
};

const relationships = (xml: string): Map<string, Relationship> => {
  const result = new Map<string, Relationship>();
  for (const match of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const tag = match[0];
    const id = attribute(tag, "Id");
    const type = attribute(tag, "Type");
    const target = attribute(tag, "Target");
    if (id && type && target) {
      result.set(id, { type, target });
    }
  }
  return result;
};

const resolveTarget = (baseDirectory: string, target: string): string => {
  if (target.startsWith("/")) {
    return posix.normalize(target.slice(1));
  }
  return posix.normalize(posix.join(baseDirectory, target));
};

const isRelationshipType = (type: string, kind: string): boolean =>
  type === kind || type.endsWith(`/${kind}`);

const sheetRelationshipsPath = (sheetPath: string): string => {
  const directory = posix.dirname(sheetPath);
  const filename = posix.basename(sheetPath);
  return `${directory}/_rels/${filename}.rels`;
};

const drawingAnchors = (
  xml: string
): Array<{
  column: number;
  row: number;
  relationshipId: string;
}> => {
  const anchors: Array<{
    column: number;
    row: number;
    relationshipId: string;
  }> = [];
  const patterns = [
    /<xdr:oneCellAnchor\b[\s\S]*?<\/xdr:oneCellAnchor>/g,
    /<xdr:twoCellAnchor\b[\s\S]*?<\/xdr:twoCellAnchor>/g,
  ];

  for (const pattern of patterns) {
    for (const match of xml.matchAll(pattern)) {
      const anchor = match[0];
      const column = anchor.match(/<xdr:col>(\d+)<\/xdr:col>/);
      const row = anchor.match(/<xdr:row>(\d+)<\/xdr:row>/);
      const embed = anchor.match(/r:embed="([^"]+)"/);
      if (column && row && embed) {
        anchors.push({
          column: Number(column[1]),
          row: Number(row[1]),
          relationshipId: embed[1],
        });
      }
    }
  }
  return anchors;
};

/**
 * Extracts images anchored in a named worksheet. The map is keyed by the
 * zero-based spreadsheet column, which matches the product columns in the
 * Google Visualization table used for product data.
 */
export const extractWorkbookImages = (
  archive: Buffer,
  sheetName: string
): Map<number, WorkbookImage[]> => {
  const entries = readZipEntries(archive);
  const workbookXml = entries.get("xl/workbook.xml")?.toString("utf8");
  const workbookRelsXml = entries
    .get("xl/_rels/workbook.xml.rels")
    ?.toString("utf8");
  if (!workbookXml || !workbookRelsXml) {
    throw new Error("Invalid XLSX: workbook relationships are missing");
  }

  const workbookRels = relationships(workbookRelsXml);
  const sheets = [...workbookXml.matchAll(/<sheet\b[^>]*>/g)];
  const sheetTag = sheets.find(
    (match) => attribute(match[0], "name") === sheetName
  )?.[0];
  if (!sheetTag) {
    const available = sheets
      .map((match) => attribute(match[0], "name"))
      .filter((name): name is string => Boolean(name));
    throw new Error(
      `Worksheet ${JSON.stringify(sheetName)} not found. Available: ${available.join(", ")}`
    );
  }

  const sheetRelationshipId = attribute(sheetTag, "r:id");
  const sheetTarget = sheetRelationshipId
    ? workbookRels.get(sheetRelationshipId)?.target
    : null;
  if (!sheetTarget) {
    throw new Error(`Worksheet ${sheetName} has no relationship target`);
  }
  const sheetPath = resolveTarget("xl", sheetTarget);
  const sheetRels = relationships(
    entries.get(sheetRelationshipsPath(sheetPath))?.toString("utf8") ?? ""
  );
  const drawingTarget = [...sheetRels.values()].find((relationship) =>
    isRelationshipType(relationship.type, "drawing")
  )?.target;
  if (!drawingTarget) {
    return new Map();
  }

  const drawingPath = resolveTarget(posix.dirname(sheetPath), drawingTarget);
  const drawingXml = entries.get(drawingPath)?.toString("utf8");
  if (!drawingXml) {
    throw new Error(`Worksheet ${sheetName} drawing is missing`);
  }
  const drawingDirectory = posix.dirname(drawingPath);
  const drawingRels = relationships(
    entries
      .get(`${drawingDirectory}/_rels/${posix.basename(drawingPath)}.rels`)
      ?.toString("utf8") ?? ""
  );

  const images = new Map<number, WorkbookImage[]>();
  for (const anchor of drawingAnchors(drawingXml)) {
    const relationship = drawingRels.get(anchor.relationshipId);
    if (!relationship || !isRelationshipType(relationship.type, "image")) {
      continue;
    }
    const mediaPath = resolveTarget(drawingDirectory, relationship.target);
    const data = entries.get(mediaPath);
    if (!data) {
      continue;
    }
    const list = images.get(anchor.column) ?? [];
    list.push({
      column: anchor.column,
      row: anchor.row,
      extension: posix.extname(mediaPath).slice(1).toLowerCase() || "jpg",
      data,
    });
    images.set(anchor.column, list);
  }

  for (const list of images.values()) {
    list.sort((left, right) => left.row - right.row);
  }
  return images;
};
