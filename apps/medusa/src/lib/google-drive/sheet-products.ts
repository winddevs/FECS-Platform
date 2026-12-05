export type SheetTable = {
  cols?: Array<{ id?: string; label?: string; type?: string }>;
  rows?: Array<{
    c?: Array<{ v?: unknown } | null>;
  }>;
};

export type SheetProduct = {
  column: number;
  code: string;
  title: string;
  styleName: string;
  handle: string;
  collection: string;
  color: string;
  material: string;
  materialDetail?: string;
  description: string;
  sizes: string[];
  price: number;
  stock: Record<string, number>;
};

export type ParsedProductTable = {
  products: SheetProduct[];
  imageRowIndex: number;
};

const REQUIRED_ROWS = [
  "Tên sản phẩm",
  "Mã SP",
  "Tên BST",
  "Hình ảnh sản phẩm",
  "Size",
  "Giá bán",
] as const;

const normalize = (value: string): string => value.trim().toLowerCase();

const cell = (table: SheetTable, row: number, column: number): string => {
  const value = table.rows?.[row]?.c?.[column]?.v;
  return value === null || value === undefined ? "" : String(value).trim();
};

const rowIndexByLabel = (table: SheetTable, label: string): number => {
  const rows = table.rows ?? [];
  for (let index = 0; index < rows.length; index += 1) {
    if (normalize(cell(table, index, 0)) === normalize(label)) {
      return index;
    }
  }
  return -1;
};

const slugify = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const numberValue = (value: string): number => {
  const digits = value.replace(/[^\d-]/g, "");
  if (!digits || digits === "-") {
    return 0;
  }
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : 0;
};

const sizesFrom = (value: string): string[] => {
  const sizes = value
    .split(/[/\\,;|]+/)
    .map((size) => size.trim().toUpperCase())
    .filter(Boolean);
  return [...new Set(sizes)];
};

const materialParts = (
  value: string
): { material: string; materialDetail?: string } => {
  const match = value.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  if (!match) {
    return { material: value };
  }
  return {
    material: match[1].trim() || value,
    materialDetail: match[2].trim() || undefined,
  };
};

export const parseVisualizationResponse = (raw: string): SheetTable => {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end < start) {
    throw new Error("Google Sheets returned an invalid response");
  }
  const parsed = JSON.parse(raw.slice(start, end + 1)) as {
    status?: string;
    table?: SheetTable;
    errors?: Array<{ message?: string }>;
  };
  if (parsed.status === "error") {
    throw new Error(
      parsed.errors?.map((error) => error.message).join("; ") ||
        "Google Sheets query failed"
    );
  }
  if (!parsed.table) {
    throw new Error("Google Sheets response has no table");
  }
  return parsed.table;
};

export const parseProductTable = (table: SheetTable): ParsedProductTable => {
  const rows: Record<(typeof REQUIRED_ROWS)[number], number> = {
    "Tên sản phẩm": -1,
    "Mã SP": -1,
    "Tên BST": -1,
    "Hình ảnh sản phẩm": -1,
    Size: -1,
    "Giá bán": -1,
  };
  for (const label of REQUIRED_ROWS) {
    rows[label] = rowIndexByLabel(table, label);
    if (rows[label] < 0) {
      throw new Error(`Google Sheet is missing row: ${label}`);
    }
  }

  const totalStockRow = rowIndexByLabel(table, "Số lượng tồn");
  const codeRow = rows["Mã SP"];
  const columnCount = Math.max(
    table.cols?.length ?? 0,
    ...(table.rows ?? []).map((row) => row.c?.length ?? 0)
  );
  const products: SheetProduct[] = [];
  const seenCodes = new Set<string>();
  const seenHandles = new Set<string>();

  for (let column = 1; column < columnCount; column += 1) {
    const code = cell(table, codeRow, column);
    if (!code) {
      continue;
    }
    if (!/^[A-Za-z0-9_-]+$/.test(code)) {
      throw new Error(`Invalid product code at column ${column}: ${code}`);
    }
    if (seenCodes.has(code.toLowerCase())) {
      throw new Error(`Duplicate product code: ${code}`);
    }
    seenCodes.add(code.toLowerCase());

    const title = cell(table, rows["Tên sản phẩm"], column);
    const collection = cell(table, rows["Tên BST"], column);
    if (!title || !collection) {
      throw new Error(`Product ${code} is missing title or collection`);
    }

    const styleMatch = title.match(/\(([^()]+)\)\s*$/);
    const styleName = styleMatch?.[1]?.trim() || title;
    const handle = slugify(styleName) || slugify(code);
    if (!handle) {
      throw new Error(`Product ${code} has an invalid handle`);
    }
    if (seenHandles.has(handle)) {
      throw new Error(`Duplicate product handle: ${handle}`);
    }
    seenHandles.add(handle);

    const sizes = sizesFrom(cell(table, rows.Size, column));
    if (sizes.length === 0) {
      throw new Error(`Product ${code} has no sizes`);
    }
    const price = numberValue(cell(table, rows["Giá bán"], column));
    if (!Number.isInteger(price) || price <= 0) {
      throw new Error(`Product ${code} has an invalid price`);
    }

    const totalStock = numberValue(cell(table, totalStockRow, column));
    const stock: Record<string, number> = {};
    for (const [index, size] of sizes.entries()) {
      const sizeRow = rowIndexByLabel(table, `Size ${size}`);
      const raw = sizeRow >= 0 ? cell(table, sizeRow, column) : "";
      if (raw) {
        stock[size] = Math.max(0, numberValue(raw));
      } else {
        const base = Math.floor(totalStock / sizes.length);
        const remainder = totalStock % sizes.length;
        stock[size] = Math.max(0, base + (index < remainder ? 1 : 0));
      }
    }

    const material = cell(table, rowIndexByLabel(table, "Chất liệu"), column);
    const parts = materialParts(material);
    products.push({
      column,
      code,
      title,
      styleName,
      handle,
      collection,
      color: cell(table, rowIndexByLabel(table, "Màu sắc"), column),
      material: parts.material,
      materialDetail: parts.materialDetail,
      description:
        cell(table, rowIndexByLabel(table, "Mô tả sản phẩm"), column) || title,
      sizes,
      price,
      stock,
    });
  }

  if (products.length === 0) {
    throw new Error("Google Sheet contains no products");
  }

  return {
    products,
    imageRowIndex: rows["Hình ảnh sản phẩm"],
  };
};
