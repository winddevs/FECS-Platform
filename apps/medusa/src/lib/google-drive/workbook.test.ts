import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";

import { extractWorkbookImages } from "./workbook";

const CRC_TABLE = Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc & 1) === 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return crc >>> 0;
});

const crc32 = (data: Buffer): number => {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const makeZip = (entries: Record<string, string | Buffer>): Buffer => {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const [name, value] of Object.entries(entries)) {
    const filename = Buffer.from(name);
    const data = Buffer.isBuffer(value) ? value : Buffer.from(value);
    const compressed = deflateRawSync(data);
    const crc = crc32(data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(filename.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, filename, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(filename.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, filename);

    offset += local.length + filename.length + compressed.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralDirectory, end]);
};

const workbook = makeZip({
  "xl/workbook.xml": `<?xml version="1.0"?>
    <workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <sheets><sheet name="Sản phẩm Kinh Doanh" sheetId="5" r:id="rId1"/></sheets>
    </workbook>`,
  "xl/_rels/workbook.xml.rels": `<?xml version="1.0"?>
    <Relationships>
      <Relationship Id="rId1" Type="worksheet" Target="/xl/worksheets/sheet5.xml"/>
    </Relationships>`,
  "xl/worksheets/sheet5.xml": "<worksheet/>",
  "xl/worksheets/_rels/sheet5.xml.rels": `<?xml version="1.0"?>
    <Relationships>
      <Relationship Id="rId1" Type="drawing" Target="../drawings/drawing5.xml"/>
    </Relationships>`,
  "xl/drawings/drawing5.xml": `<?xml version="1.0"?>
    <xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <xdr:oneCellAnchor>
        <xdr:from><xdr:col>1</xdr:col><xdr:row>5</xdr:row></xdr:from>
        <xdr:pic><xdr:blipFill><a:blip r:embed="rId1"/></xdr:blipFill></xdr:pic>
      </xdr:oneCellAnchor>
      <xdr:twoCellAnchor>
        <xdr:from><xdr:col>2</xdr:col><xdr:row>5</xdr:row></xdr:from>
        <xdr:pic><xdr:blipFill><a:blip r:embed="rId2"/></xdr:blipFill></xdr:pic>
      </xdr:twoCellAnchor>
    </xdr:wsDr>`,
  "xl/drawings/_rels/drawing5.xml.rels": `<?xml version="1.0"?>
    <Relationships>
      <Relationship Id="rId1" Type="image" Target="../media/image1.jpg"/>
      <Relationship Id="rId2" Type="image" Target="../media/image2.png"/>
    </Relationships>`,
  "xl/media/image1.jpg": Buffer.from([0xff, 0xd8, 0xff, 0x01]),
  "xl/media/image2.png": Buffer.from([0x89, 0x50, 0x4e, 0x47]),
});

test("extracts embedded images by worksheet column", () => {
  const images = extractWorkbookImages(workbook, "Sản phẩm Kinh Doanh");

  assert.deepEqual([...images.keys()].sort(), [1, 2]);
  assert.deepEqual(
    images.get(1)?.[0]?.data,
    Buffer.from([0xff, 0xd8, 0xff, 0x01])
  );
  assert.equal(images.get(1)?.[0]?.extension, "jpg");
  assert.deepEqual(
    images.get(2)?.[0]?.data,
    Buffer.from([0x89, 0x50, 0x4e, 0x47])
  );
  assert.equal(images.get(2)?.[0]?.extension, "png");
  assert.equal(images.get(1)?.[0]?.row, 5);
});
