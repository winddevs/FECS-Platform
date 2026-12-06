/**
 * BIBAE STUDIOS catalogue, transcribed from the brand workbook.
 *
 * Source sheets: "Sản phẩm Kinh Doanh", "BST IN BETWEEN" and "BẢNG SIZE".
 * Keep customer-facing prices in VND and sizes as the strings shown in store.
 */

export const BIBAE_BRAND_NAME = "BIBAE STUDIOS";
export const BIBAE_COLLECTION = {
  title: "IN BETWEEN",
  handle: "in-between",
} as const;

/**
 * Customer-facing product taxonomy. Keep handles stable: they are the
 * storefront URLs (`/categories/<handle>`).
 */
export const BIBAE_CATEGORIES = [
  {
    name: "Áo",
    handle: "ao",
    description: "Áo sơ mi, áo linen, áo thun và áo lụa của BIBAE STUDIOS.",
    rank: 0,
  },
  {
    name: "Đầm",
    handle: "dam",
    description: "Đầm lụa, đầm ngắn và đầm hai dây của BIBAE STUDIOS.",
    rank: 1,
  },
  {
    name: "Chân váy",
    handle: "chan-vay",
    description: "Chân váy ngắn và chân váy dài của BIBAE STUDIOS.",
    rank: 2,
  },
  {
    name: "Quần",
    handle: "quan",
    description: "Quần short và quần dài của BIBAE STUDIOS.",
    rank: 3,
  },
] as const;
export type BibaeCategoryHandle = (typeof BIBAE_CATEGORIES)[number]["handle"];
export const BIBAE_SIZE_GUIDE = [
  { size: "S", bust: 84, waist: 66, hip: 90 },
  { size: "M", bust: 88, waist: 70, hip: 94 },
  { size: "L", bust: 94, waist: 74, hip: 98 },
] as const;

export const BIBAE_SIZE_NOTE =
  "Thông số kích thước có thể chênh lệch 1–2 cm. Màu sắc thực tế có thể chênh lệch nhẹ tùy điều kiện ánh sáng và thiết bị hiển thị.";

export const BIBAE_CARE_GUIDES = {
  default: [
    "Ưu tiên giặt tay với nước lạnh.",
    "Không sử dụng chất tẩy mạnh.",
    "Không vắt xoắn, hạn chế sấy.",
    "Ủi ở nhiệt độ thấp.",
  ],
  linen: [
    "Ưu tiên giặt tay với nước lạnh.",
    "Không sử dụng chất tẩy mạnh.",
    "Hạn chế sấy ở nhiệt độ cao.",
    "Phơi ở nơi thoáng mát, tránh ánh nắng trực tiếp.",
  ],
  detailed: [
    "Khuyến khích giặt tay với nước lạnh để duy trì phom dáng và chất lượng sản phẩm.",
    "Giặt riêng các sản phẩm khác màu.",
    "Không ngâm lâu, không sử dụng chất tẩy mạnh.",
    "Không vắt xoắn hoặc sấy ở nhiệt độ cao.",
    "Phơi tự nhiên ở nơi thoáng mát, tránh ánh nắng trực tiếp.",
    "Ủi ở nhiệt độ phù hợp với chất liệu.",
  ],
} as const;

export type BibaeCareGuide = keyof typeof BIBAE_CARE_GUIDES;

export type BibaeProduct = {
  code: string;
  /** Storefront title: Vietnamese descriptor followed by the style name. */
  title: string;
  /** Short style name used in metadata. */
  styleName: string;
  handle: string;
  categoryHandle: BibaeCategoryHandle;
  imageFile: string;
  color: string;
  material: string;
  materialDetail?: string;
  sizes: readonly string[];
  price: number;
  stock: Readonly<Record<string, number>>;
  description: string;
  fit?: string;
  design?: string;
  gift?: string;
  model?: string;
  care: BibaeCareGuide;
};

export const BIBAE_PRODUCTS = [
  {
    code: "BB_01",
    title: "Sơ mi lụa ánh xám — MODERN SHIRT",
    styleName: "MODERN SHIRT",
    handle: "modern-shirt",
    categoryHandle: "ao",
    imageFile: "bb-01.jpg",
    color: "Xám",
    material: "Silk ánh",
    materialDetail: "70% viscose, 5% sợi sữa",
    sizes: ["S", "M"],
    price: 750_000,
    stock: { S: 10, M: 10 },
    description:
      "Sơ mi từ chất liệu silk ánh với sắc xám trung tính, thuộc bộ sưu tập IN BETWEEN. Thiết kế hướng đến sự thoải mái và tinh tế trong nhịp sống mỗi ngày.",
    care: "default",
  },
  {
    code: "BB_02",
    title: "Đầm lụa hai dây — THE SLIP DRESS",
    styleName: "THE SLIP DRESS",
    handle: "the-slip-dress",
    categoryHandle: "dam",
    imageFile: "bb-02.jpg",
    color: "Đen",
    material: "Lụa Ý",
    materialDetail: "100% polyester",
    sizes: ["S", "M"],
    price: 850_000,
    stock: { S: 10, M: 10 },
    description:
      "Đầm hai dây dáng dài, phom suông xòe nhẹ kết hợp cùng chất liệu lụa mềm mại, tạo độ rủ tự nhiên. Thiết kế tối giản, thanh lịch, đi kèm khăn phối đa năng, linh hoạt trong cách tạo kiểu.",
    fit: "Dáng suông, xòe nhẹ về gấu",
    gift: "Khăn voan tơ chấm bi",
    care: "default",
  },
  {
    code: "BB_03",
    title: "Đầm ngắn nơ — KNOT-DETAIL MINI DRESS",
    styleName: "KNOT-DETAIL MINI DRESS",
    handle: "knot-detail-mini-dress",
    categoryHandle: "dam",
    imageFile: "bb-03.jpg",
    color: "Đen",
    material: "Linen Lyocell",
    materialDetail: "70% linen, 30% lyocell",
    sizes: ["S", "M"],
    price: 899_000,
    stock: { S: 10, M: 10 },
    description:
      "Đầm ngắn dáng chữ A, thiết kế sát nách với cổ U và chi tiết thắt nút tinh tế phía trước. Phom dáng rộng rãi, không ôm eo, mang đến sự thoải mái cùng vẻ ngoài thanh lịch, hiện đại.",
    fit: "Dáng chữ A, rộng rãi, không ôm eo",
    design: "Sát nách, cổ U, chi tiết thắt nút phía trước",
    care: "linen",
  },
  {
    code: "BB_05",
    title: "Áo linen nơ — DOUBLE-KNOT TOP",
    styleName: "DOUBLE-KNOT TOP",
    handle: "double-knot-top",
    categoryHandle: "ao",
    imageFile: "bb-05.jpg",
    color: "Trắng kem",
    material: "Linen Lyocell",
    materialDetail: "70% linen, 30% lyocell",
    sizes: ["S", "M", "L"],
    price: 690_000,
    stock: { S: 10, M: 10, L: 5 },
    description:
      "Áo dài tay cổ tròn, nổi bật với hai chi tiết thắt nút phía trước và phần vạt mở nhẹ. Phom dáng vừa vặn, tay áo loe nhẹ mang đến vẻ ngoài nữ tính, hiện đại mà vẫn giữ tinh thần tối giản.",
    fit: "Dáng suông vừa vặn",
    design: "Cổ tròn, tay dài loe nhẹ, hai chi tiết thắt nút phía trước",
    care: "linen",
  },
  {
    code: "BB_06",
    title: "Quần short linen — TAILORED SHORTS",
    styleName: "TAILORED SHORTS",
    handle: "tailored-shorts",
    categoryHandle: "quan",
    imageFile: "bb-06.jpg",
    color: "Đen",
    material: "Linen Lyocell",
    materialDetail: "70% linen, 30% lyocell",
    sizes: ["S", "M", "L"],
    price: 550_000,
    stock: { S: 10, M: 10, L: 5 },
    description:
      "Quần short cạp cao, thiết kế tối giản và thanh lịch. Linh hoạt trong phối đồ, phù hợp với phong cách thường ngày hiện đại.",
    fit: "Tailored fit",
    design: "Cạp cao, túi xẻ hai bên",
    model: "Cao 170 cm, số đo ba vòng 80 – 60 – 87 cm, mặc size S.",
    care: "detailed",
  },
  {
    code: "BB_07",
    title: "Áo lụa cổ rộng — WIDE-NECK TOP",
    styleName: "WIDE-NECK TOP",
    handle: "wide-neck-top",
    categoryHandle: "ao",
    imageFile: "bb-07.jpg",
    color: "Trắng kem",
    material: "Lụa",
    materialDetail: "100% polyester",
    sizes: ["S", "M", "L"],
    price: 450_000,
    stock: { S: 10, M: 10, L: 5 },
    description:
      "Áo lụa tay ngắn với thiết kế cổ thuyền thanh lịch, phom dáng suông nhẹ tạo cảm giác thoải mái khi mặc. Đường nét tối giản kết hợp cùng độ rủ mềm mại, mang đến vẻ ngoài tinh tế và hiện đại.",
    fit: "Relaxed fit",
    design: "Cổ thuyền, tay ngắn, thân suông",
    model: "Cao 170 cm, số đo ba vòng 80 – 60 – 87 cm, mặc size S.",
    care: "detailed",
  },
  {
    code: "BB_08",
    title: "Chân váy ngắn phối ren — LACE-TRIM SKIRT",
    styleName: "LACE-TRIM SKIRT",
    handle: "lace-trim-skirt",
    categoryHandle: "chan-vay",
    imageFile: "bb-08.jpg",
    color: "Trắng kem",
    material: "Lụa Ý",
    materialDetail: "100% polyester",
    sizes: ["S", "M", "L"],
    price: 490_000,
    stock: { S: 10, M: 10, L: 5 },
    description:
      "Chân váy ngắn với phom dáng chữ A nhẹ, tạo điểm nhấn bằng chi tiết ren hoa tinh tế ở gấu váy. Thiết kế cân bằng giữa nét nữ tính và phong cách tối giản hiện đại.",
    fit: "A-line fit",
    design: "Chân váy ngắn, gấu váy phối ren hoa",
    model: "Cao 170 cm, số đo ba vòng 80 – 60 – 87 cm, mặc size S.",
    care: "detailed",
  },
  {
    code: "BB_09",
    title: "Quần dài ống suông — STRAIGHT-LEG TROUSERS",
    styleName: "STRAIGHT-LEG TROUSERS",
    handle: "straight-leg-trousers",
    categoryHandle: "quan",
    imageFile: "bb-09.jpg",
    color: "Trắng kem",
    material: "Linen Lyocell",
    materialDetail: "70% linen, 30% lyocell",
    sizes: ["S", "M", "L"],
    price: 790_000,
    stock: { S: 10, M: 10, L: 5 },
    description:
      "Quần dài với phom dáng ống suông, đường cắt tối giản tạo hiệu ứng kéo dài đôi chân. Thiết kế thanh lịch, thoải mái và linh hoạt trong phối đồ hằng ngày.",
    fit: "Straight-leg fit",
    design: "Cạp cao, ống suông dài",
    model: "Cao 170 cm, số đo ba vòng 80 – 60 – 87 cm, mặc size S.",
    care: "detailed",
  },
  {
    code: "BB_10",
    title: "Áo thun cổ tròn — RELAXED TEE",
    styleName: "RELAXED TEE",
    handle: "relaxed-tee",
    categoryHandle: "ao",
    imageFile: "bb-10.jpg",
    color: "Đen / Trắng kem",
    material: "Thun gạo",
    sizes: ["S", "M"],
    price: 410_000,
    stock: { S: 25, M: 25 },
    description:
      "Áo thun cổ tròn với phom dáng rộng thoải mái, thiết kế tối giản và linh hoạt trong phối đồ. Một lựa chọn dành cho phong cách thường ngày hiện đại.",
    fit: "Relaxed fit",
    design: "Cổ tròn, tay ngắn",
    model: "Cao 168 cm, số đo ba vòng 80 – 60 – 87 cm, mặc size S.",
    care: "detailed",
  },
  {
    code: "BB_11",
    title: "Chân váy ngắn dáng A — A-LINE MINI SKIRT",
    styleName: "A-LINE MINI SKIRT",
    handle: "a-line-mini-skirt",
    categoryHandle: "chan-vay",
    imageFile: "bb-11.jpg",
    color: "Đen",
    material: "Tuytsi",
    materialDetail: "97% polyester, 3% spandex",
    sizes: ["S", "M", "L"],
    price: 495_000,
    stock: { S: 10, M: 10, L: 5 },
    description:
      "Chân váy ngắn dáng chữ A với đường cắt gọn gàng, tạo điểm nhấn bằng các đường may dọc thân váy. Thiết kế tối giản, tôn dáng và linh hoạt trong phối đồ hằng ngày.",
    fit: "A-line fit",
    design: "Dáng ngắn, đường may dọc thân váy, gấu xòe nhẹ",
    model: "Cao 170 cm, số đo ba vòng 80 – 60 – 87 cm, mặc size S.",
    care: "detailed",
  },
  {
    code: "BB_12",
    title: "Đầm ngắn xẻ lưng V — V-BACK MINI DRESS",
    styleName: "V-BACK MINI DRESS",
    handle: "v-back-mini-dress",
    categoryHandle: "dam",
    imageFile: "bb-12.jpg",
    color: "Đen",
    material: "Tuytsi",
    materialDetail: "97% polyester, 3% spandex",
    sizes: ["S", "M", "L"],
    price: 789_000,
    stock: { S: 10, M: 10, L: 5 },
    description:
      "Đầm ngắn sát nách với phom dáng ôm nhẹ phần eo, kết hợp cùng chân váy xòe mềm mại. Thiết kế cổ thuyền phía trước và lưng khoét chữ V tạo điểm nhấn tinh tế, mang đến vẻ ngoài nữ tính và thanh lịch.",
    fit: "Fit & flare",
    design: "Cổ thuyền, sát nách, lưng khoét chữ V, gấu váy xòe",
    model: "Cao 170 cm, số đo ba vòng 80 – 60 – 87 cm, mặc size S.",
    care: "detailed",
  },
  {
    code: "BB_13",
    title: "Chân váy lụa — MUSE SKIRT",
    styleName: "MUSE SKIRT",
    handle: "muse-skirt",
    categoryHandle: "chan-vay",
    imageFile: "bb-13.jpg",
    color: "Đen",
    material: "Lụa",
    materialDetail: "100% polyester",
    sizes: ["S", "M", "L"],
    price: 650_000,
    stock: { S: 2, M: 2, L: 1 },
    description:
      "Chân váy dài với phom dáng suông xòe nhẹ, nổi bật với độ rủ mềm mại và chuyển động tự nhiên. Thiết kế tối giản, thanh lịch và linh hoạt trong phối đồ.",
    fit: "A-line fit",
    design: "Dáng dài, gấu váy xòe nhẹ",
    model: "Cao 170 cm, số đo ba vòng 80 – 60 – 87 cm, mặc size S.",
    care: "detailed",
  },
] as const satisfies readonly BibaeProduct[];
