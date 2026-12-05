import assert from "node:assert/strict";
import { test } from "node:test";

import {
  parseProductTable,
  parseVisualizationResponse,
} from "./sheet-products";

const response = (rows: Array<Array<string | null>>) =>
  `/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify({
    version: "0.6",
    status: "ok",
    table: {
      cols: [{ id: "A", label: "Sản phẩm", type: "string" }],
      rows: rows.map((row) => ({
        c: row.map((value) => (value === null ? null : { v: value })),
      })),
    },
  })});`;

const table = parseVisualizationResponse(
  response([
    ["STT", "1", "2"],
    [
      "Tên sản phẩm",
      "Sơ Mi - Silk Ánh Xám - (MODERN SHIRT)",
      "Đầm Lụa Hai Dây - (THE SLIP DRESS)",
    ],
    ["Mã SP", "BB_01", "BB_02"],
    ["Tên BST", "IN BETWEEN", "IN BETWEEN"],
    ["Hình ảnh sản phẩm", null, null],
    ["Màu sắc", "Xám", "Đen"],
    ["Chất liệu", "Silk ánh (70% viscose)", "Lụa Ý (100% polyester)"],
    ["Mô tả sản phẩm", "Mô tả áo", "Mô tả đầm"],
    ["Size", "S/M", "S/M/L"],
    ["Giá bán", "750.000 đ", "850.000 đ"],
    ["Số lượng tồn", "20", "25"],
    ["Size S", "10", "10"],
    ["Size M", "10", "10"],
    ["Size L", null, "5"],
  ])
);

test("parses product columns from the transposed business sheet", () => {
  const result = parseProductTable(table);

  assert.equal(result.imageRowIndex, 4);
  assert.deepEqual(
    result.products.map((product) => ({
      code: product.code,
      handle: product.handle,
      price: product.price,
      sizes: product.sizes,
      stock: product.stock,
      material: product.material,
      materialDetail: product.materialDetail,
      column: product.column,
    })),
    [
      {
        code: "BB_01",
        handle: "modern-shirt",
        price: 750000,
        sizes: ["S", "M"],
        stock: { S: 10, M: 10 },
        material: "Silk ánh",
        materialDetail: "70% viscose",
        column: 1,
      },
      {
        code: "BB_02",
        handle: "the-slip-dress",
        price: 850000,
        sizes: ["S", "M", "L"],
        stock: { S: 10, M: 10, L: 5 },
        material: "Lụa Ý",
        materialDetail: "100% polyester",
        column: 2,
      },
    ]
  );
});

test("rejects duplicate product codes before any import", () => {
  const duplicate = parseVisualizationResponse(
    response([
      ["Tên sản phẩm", "Áo A - (A)", "Áo B - (B)"],
      ["Mã SP", "BB_01", "BB_01"],
      ["Tên BST", "IN BETWEEN", "IN BETWEEN"],
      ["Hình ảnh sản phẩm", null, null],
      ["Size", "S", "S"],
      ["Giá bán", "100.000 đ", "100.000 đ"],
    ])
  );

  assert.throws(() => parseProductTable(duplicate), /duplicate product code/i);
});
