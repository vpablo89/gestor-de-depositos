import { sql } from "@/lib/db";
import { levelLabel } from "@/lib/labels";
import {
  ensureNumericCodes,
  nextNumericCode,
  normalizeNumericCode,
} from "@/lib/product-codes";
import { matchesProductSearch, productSearchReady } from "@/lib/product-search";
import {
  isPresentationUnit,
  isProductPresentation,
  presentationDetails,
} from "@/lib/presentation";
import { ensureSeeded } from "@/lib/seed";
import type {
  MetricsSummary,
  Movement,
  Product,
  ProductLocation,
  Rack,
  Shelf,
  SlotOccupancy,
  WarehousePosition,
} from "@/lib/types";

let warehouseSchemaReady: Promise<void> | null = null;

export function ensureWarehouseSchema(): Promise<void> {
  warehouseSchemaReady ??= (async () => {
    await sql(
      "alter table pallet_items add column if not exists pickup_priority integer",
    );
    await sql(
      "alter table shelf_items add column if not exists pickup_priority integer",
    );
    await sql(
      "alter table playa_items add column if not exists pickup_priority integer",
    );
    await sql(
      "alter table movements add column if not exists source_location_label text",
    );
    await sql(
      "alter table movements add column if not exists dest_location_label text",
    );
    await sql(
      "alter table movements drop constraint if exists movements_movement_type_check",
    );
    await sql(
      `alter table movements add constraint movements_movement_type_check
       check (movement_type in ('entrada', 'salida', 'interno'))`,
    );
    await sql(
      "alter table products add column if not exists detail text not null default ''",
    );
    await sql(
      "alter table products add column if not exists presentation text",
    );
    await sql(
      "alter table products add column if not exists content_unit text",
    );
    await sql(
      "alter table products add column if not exists content_amount double precision",
    );
  })().catch((error: unknown) => {
    warehouseSchemaReady = null;
    throw error;
  });
  return warehouseSchemaReady;
}

function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return String(value ?? "");
}

function asDateOnly(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const s = String(value);
  return s.slice(0, 10);
}

function mapProduct(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    code: String(row.code),
    numeric_code: String(row.numeric_code ?? ""),
    description_es: String(row.description_es),
    description_en: String(row.description_en),
    detail: String(row.detail ?? ""),
    brand: String(row.brand ?? ""),
    category: String(row.category ?? ""),
    presentation: isProductPresentation(row.presentation)
      ? row.presentation
      : null,
    content_unit: isPresentationUnit(row.content_unit) ? row.content_unit : null,
    content_amount:
      row.content_amount == null ? null : Number(row.content_amount),
    weight_kg: row.weight_kg == null ? null : Number(row.weight_kg),
    width_cm: row.width_cm == null ? null : Number(row.width_cm),
    height_cm: row.height_cm == null ? null : Number(row.height_cm),
    depth_cm: row.depth_cm == null ? null : Number(row.depth_cm),
    stock: Math.max(0, Number(row.stock ?? 0)),
    expiry_date: asDateOnly(row.expiry_date),
    photo_url: row.photo_url == null ? null : String(row.photo_url),
    physical_details: String(row.physical_details ?? ""),
    created_at: asIso(row.created_at),
  };
}

export async function listProducts(search = ""): Promise<Product[]> {
  await ensureSeeded();
  await ensureNumericCodes();
  await ensureWarehouseSchema();
  const q = search.trim();
  const rows = await sql<Record<string, unknown>>(
    "select * from products order by numeric_code, code",
  );
  const products = rows.map(mapProduct);
  if (!productSearchReady(q)) return products;
  return products.filter((product) => matchesProductSearch(product, q));
}

export async function getProduct(id: string): Promise<Product | null> {
  await ensureSeeded();
  await ensureNumericCodes();
  const rows = await sql<Record<string, unknown>>(
    "select * from products where id = $1",
    [id],
  );
  return rows[0] ? mapProduct(rows[0]) : null;
}

export async function listRacks(): Promise<Rack[]> {
  await ensureSeeded();
  return sql<Rack>("select * from racks order by orientation");
}

export async function getRackOccupancy(rackId: string): Promise<SlotOccupancy[]> {
  await ensureSeeded();
  const slots = await sql<{
    id: string;
    rack_id: string;
    position: number;
    level: number;
  }>(
    `select id, rack_id, position, level from rack_slots
     where rack_id = $1
     order by position, level`,
    [rackId],
  );

  const pallets = await sql<{ id: string; slot_id: string; label: string }>(
    `select p.id, p.slot_id, p.label
     from pallets p
     join rack_slots s on s.id = p.slot_id
     where s.rack_id = $1`,
    [rackId],
  );
  const palletBySlot = new Map(pallets.map((p) => [p.slot_id, p]));

  const items = await sql<Record<string, unknown>>(
    `select pi.id, pi.pallet_id, pi.product_id, pi.quantity,
            pr.code, pr.numeric_code, pr.description_es, pr.description_en, pr.brand, pr.category,
            pr.weight_kg, pr.width_cm, pr.height_cm, pr.depth_cm, pr.stock,
            pr.expiry_date, pr.photo_url, pr.physical_details, pr.created_at
     from pallet_items pi
     join pallets p on p.id = pi.pallet_id
     join rack_slots s on s.id = p.slot_id
     join products pr on pr.id = pi.product_id
     where s.rack_id = $1`,
    [rackId],
  );

  const itemsByPallet = new Map<
    string,
    Array<SlotOccupancy["items"][number]>
  >();
  for (const row of items) {
    const palletId = String(row.pallet_id);
    const list = itemsByPallet.get(palletId) ?? [];
    list.push({
      id: String(row.id),
      pallet_id: palletId,
      product_id: String(row.product_id),
      quantity: Number(row.quantity),
      product: mapProduct({ ...row, id: row.product_id }),
    });
    itemsByPallet.set(palletId, list);
  }

  return slots.map((slot) => {
    const pallet = palletBySlot.get(slot.id) ?? null;
    return {
      slot,
      pallet,
      items: pallet ? (itemsByPallet.get(pallet.id) ?? []) : [],
    };
  });
}

export async function listShelves(): Promise<
  Array<
    Shelf & {
      items: Array<{
        id: string;
        level: number;
        quantity: number;
        product: Product;
      }>;
    }
  >
> {
  await ensureSeeded();
  const shelves = await sql<Record<string, unknown>>(
    "select * from shelves order by sort_order, name",
  );
  const items = await sql<Record<string, unknown>>(
    `select si.id, si.shelf_id, si.level, si.quantity, si.product_id,
            pr.code, pr.numeric_code, pr.description_es, pr.description_en, pr.brand, pr.category,
            pr.weight_kg, pr.width_cm, pr.height_cm, pr.depth_cm, pr.stock,
            pr.expiry_date, pr.photo_url, pr.physical_details, pr.created_at
     from shelf_items si
     join products pr on pr.id = si.product_id`,
  );
  const byShelf = new Map<string, typeof items>();
  for (const item of items) {
    const shelfId = String(item.shelf_id);
    const list = byShelf.get(shelfId) ?? [];
    list.push(item);
    byShelf.set(shelfId, list);
  }

  return shelves.map((shelf) => ({
    id: String(shelf.id),
    name: String(shelf.name),
    kind: shelf.kind as Shelf["kind"],
    width_cm: Number(shelf.width_cm),
    height_cm: shelf.height_cm == null ? null : Number(shelf.height_cm),
    length_cm: shelf.length_cm == null ? null : Number(shelf.length_cm),
    levels: Number(shelf.levels),
    sort_order: Number(shelf.sort_order),
    items: (byShelf.get(String(shelf.id)) ?? [])
      .map((row) => ({
        id: String(row.id),
        level: Number(row.level),
        quantity: Number(row.quantity),
        product: mapProduct({ ...row, id: row.product_id }),
      }))
      .sort((a, b) => a.level - b.level),
  }));
}

export async function listMovements(limit = 100): Promise<
  Array<Movement & { product: Product }>
> {
  await ensureSeeded();
  await ensureWarehouseSchema();
  const rows = await sql<Record<string, unknown>>(
    `select m.*, pr.code, pr.numeric_code, pr.description_es, pr.description_en, pr.brand, pr.category,
            pr.weight_kg, pr.width_cm, pr.height_cm, pr.depth_cm, pr.stock,
            pr.expiry_date, pr.photo_url, pr.physical_details, pr.created_at as product_created_at
     from movements m
     join products pr on pr.id = m.product_id
     order by m.created_at desc
     limit $1`,
    [limit],
  );
  return rows.map(mapMovementRow);
}

export async function getDashboardStats() {
  await ensureSeeded();
  const [products] = await sql<{ count: number; stock: number }>(
    "select count(*)::int as count, coalesce(sum(stock),0)::int as stock from products",
  );
  const [slots] = await sql<{ total: number; used: number }>(
    `select
       (select count(*)::int from rack_slots) as total,
       (select count(*)::int from pallets) as used`,
  );
  const [mov] = await sql<{ entradas: number; salidas: number }>(
    `select
       coalesce(sum(case when movement_type = 'entrada' then quantity else 0 end),0)::int as entradas,
       coalesce(sum(case when movement_type = 'salida' then quantity else 0 end),0)::int as salidas
     from movements
     where created_at >= now() - interval '30 days'`,
  );
  const expiring = await sql<Record<string, unknown>>(
    `select * from products
     where expiry_date is not null
       and expiry_date <= current_date + interval '60 days'
     order by expiry_date
     limit 8`,
  );
  return {
    totalProducts: Number(products?.count ?? 0),
    totalStock: Number(products?.stock ?? 0),
    occupancyPercent:
      Number(slots?.total ?? 0) === 0
        ? 0
        : Math.round((Number(slots?.used ?? 0) / Number(slots.total)) * 100),
    entradas30: Number(mov?.entradas ?? 0),
    salidas30: Number(mov?.salidas ?? 0),
    expiring: expiring.map(mapProduct),
  };
}

export async function getMetrics(
  fromIso: string,
  toIso: string,
): Promise<MetricsSummary> {
  await ensureSeeded();
  const products = await listProducts();
  const movements = await sql<Record<string, unknown>>(
    `select * from movements
     where created_at >= $1::timestamptz
       and created_at <= $2::timestamptz
     order by created_at`,
    [fromIso, toIso],
  );

  let entradas = 0;
  let salidas = 0;
  const byProduct = new Map<string, { entradas: number; salidas: number }>();
  const monthlyMap = new Map<string, { entradas: number; salidas: number }>();

  for (const row of movements) {
    const qty = Number(row.quantity);
    const type = String(row.movement_type);
    const productId = String(row.product_id);
    const month = asIso(row.created_at).slice(0, 7);
    const productAgg = byProduct.get(productId) ?? { entradas: 0, salidas: 0 };
    const monthAgg = monthlyMap.get(month) ?? { entradas: 0, salidas: 0 };
    if (type === "entrada") {
      entradas += qty;
      productAgg.entradas += qty;
      monthAgg.entradas += qty;
    } else {
      salidas += qty;
      productAgg.salidas += qty;
      monthAgg.salidas += qty;
    }
    byProduct.set(productId, productAgg);
    monthlyMap.set(month, monthAgg);
  }

  const productIndex = new Map(products.map((p) => [p.id, p]));
  const ranked = [...byProduct.entries()]
    .map(([productId, agg]) => ({
      product: productIndex.get(productId)!,
      quantity: agg.salidas,
      entradas: agg.entradas,
      salidas: agg.salidas,
    }))
    .filter((r) => r.product);

  const topSalidas = [...ranked]
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5)
    .map((r) => ({ product: r.product, quantity: r.quantity }));

  const withSalidas = ranked.filter((r) => r.quantity > 0);
  const bottomSalidas = [...withSalidas]
    .sort((a, b) => a.quantity - b.quantity)
    .slice(0, 5)
    .map((r) => ({ product: r.product, quantity: r.quantity }));

  const monthly = [...monthlyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, agg]) => ({ month, ...agg }));

  const byProductMonthly = ranked
    .sort((a, b) => b.salidas + b.entradas - (a.salidas + a.entradas))
    .map((r) => ({
      productCode: r.product.code,
      productName: r.product.description_es,
      entradas: r.entradas,
      salidas: r.salidas,
    }));

  const monthsCount = Math.max(monthly.length, 1);
  const totalMoves = entradas + salidas;
  const [slots] = await sql<{ total: number; used: number }>(
    `select
       (select count(*)::int from rack_slots) as total,
       (select count(*)::int from pallets) as used`,
  );

  const expiring = products
    .filter((p) => {
      if (!p.expiry_date) return false;
      const expiry = new Date(p.expiry_date);
      const limit = new Date();
      limit.setDate(limit.getDate() + 60);
      return expiry <= limit;
    })
    .sort((a, b) => (a.expiry_date ?? "").localeCompare(b.expiry_date ?? ""));

  return {
    totalProducts: products.length,
    totalStock: products.reduce((sum, p) => sum + p.stock, 0),
    entradas,
    salidas,
    occupancyPercent:
      Number(slots?.total ?? 0) === 0
        ? 0
        : Math.round((Number(slots?.used ?? 0) / Number(slots.total)) * 100),
    topSalidas,
    bottomSalidas,
    monthly,
    byProductMonthly,
    expiring,
    averages: {
      avgEntradas: Math.round(entradas / monthsCount),
      avgSalidas: Math.round(salidas / monthsCount),
      salidaSharePercent:
        totalMoves === 0 ? 0 : Math.round((salidas / totalMoves) * 100),
    },
  };
}

export async function createProduct(input: {
  code: string;
  numeric_code?: string;
  description_es: string;
  description_en: string;
  detail?: string;
  presentation?: Product["presentation"];
  content_unit?: unknown;
  content_amount?: unknown;
  quick?: boolean;
  brand: string;
  category: string;
  weight_kg: number | null;
  width_cm: number | null;
  height_cm: number | null;
  depth_cm: number | null;
  stock: number;
  expiry_date: string | null;
  photo_url: string | null;
  physical_details: string;
}): Promise<Product> {
  await ensureSeeded();
  await ensureNumericCodes();
  await ensureWarehouseSchema();
  const requestedNumeric = (input.numeric_code ?? "").trim();
  const numericCode = requestedNumeric
    ? normalizeNumericCode(requestedNumeric)
    : await nextNumericCode();
  const code = input.code.trim() || (input.quick && numericCode ? `REG-${numericCode}` : "");
  const descriptionEs = input.description_es.trim();
  const detail = (input.detail ?? "").trim();
  const presentation = input.presentation ?? null;
  const brand = input.brand.trim();
  const category = input.category.trim();
  const stock = Number(input.stock);
  if (!code) throw new Error("Ingresá el código del producto");
  if (!numericCode) {
    throw new Error("El código numérico tiene que tener 5 dígitos");
  }
  if (!descriptionEs) throw new Error("Ingresá el nombre del producto");
  if (input.quick && !detail) throw new Error("Ingresá la descripción");
  if (input.quick && !presentation) {
    throw new Error("Elegí si viene en caja, bolsa, lata, balde o bidón");
  }
  const packing = input.quick
    ? presentationDetails(
        presentation,
        input.content_unit,
        input.content_amount,
      )
    : null;
  if (!input.quick && !brand) throw new Error("Ingresá la marca");
  if (!category) throw new Error("Ingresá el rubro");
  if (!Number.isInteger(stock) || stock < 0) {
    throw new Error("El stock no puede ser negativo");
  }
  const duplicate = await sql<{ id: string }>(
    "select id from products where lower(code) = lower($1)",
    [code],
  );
  if (duplicate[0]) throw new Error("Ya existe un producto con ese código");
  const duplicateNumeric = await sql<{ id: string }>(
    "select id from products where numeric_code = $1",
    [numericCode],
  );
  if (duplicateNumeric[0]) {
    throw new Error("Ya existe un producto con ese código numérico");
  }

  const id = crypto.randomUUID();
  await sql(
    `insert into products (
       id, code, numeric_code, description_es, description_en, detail, brand, category,
       presentation, content_unit, content_amount, weight_kg, width_cm, height_cm,
       depth_cm, stock, expiry_date, photo_url, physical_details
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
    [
      id,
      code,
      numericCode,
      descriptionEs,
      input.description_en.trim() || descriptionEs,
      detail,
      brand,
      category,
      presentation,
      packing?.content_unit ?? null,
      packing?.content_amount ?? null,
      input.weight_kg,
      input.width_cm,
      input.height_cm,
      input.depth_cm,
      stock,
      input.expiry_date,
      input.photo_url,
      input.physical_details,
    ],
  );
  const product = await getProduct(id);
  if (!product) throw new Error("No se pudo crear el producto");
  return product;
}

export async function updateProduct(
  id: string,
  input: {
    code: string;
    numeric_code?: string;
    description_es: string;
    description_en: string;
    brand: string;
    category: string;
    weight_kg: number | null;
    width_cm: number | null;
    height_cm: number | null;
    depth_cm: number | null;
    expiry_date: string | null;
    photo_url: string | null;
    physical_details: string;
  },
): Promise<Product> {
  const current = await getProduct(id);
  if (!current) throw new Error("Producto no encontrado");
  const code = input.code.trim();
  const numericCode = normalizeNumericCode(
    (input.numeric_code ?? current.numeric_code).trim(),
  );
  const descriptionEs = input.description_es.trim();
  const brand = input.brand.trim();
  const category = input.category.trim();
  if (!code) throw new Error("Ingresá el código del producto");
  if (!numericCode) {
    throw new Error("El código numérico tiene que tener 5 dígitos");
  }
  if (!descriptionEs) throw new Error("Ingresá el nombre del producto");
  if (!brand) throw new Error("Ingresá la marca");
  if (!category) throw new Error("Ingresá el rubro");
  const duplicate = await sql<{ id: string }>(
    "select id from products where lower(code) = lower($1) and id <> $2",
    [code, id],
  );
  if (duplicate[0]) throw new Error("Ya existe un producto con ese código");
  const duplicateNumeric = await sql<{ id: string }>(
    "select id from products where numeric_code = $1 and id <> $2",
    [numericCode, id],
  );
  if (duplicateNumeric[0]) {
    throw new Error("Ya existe un producto con ese código numérico");
  }

  await sql(
    `update products set
       code = $2,
       numeric_code = $3,
       description_es = $4,
       description_en = $5,
       brand = $6,
       category = $7,
       weight_kg = $8,
       width_cm = $9,
       height_cm = $10,
       depth_cm = $11,
       expiry_date = $12,
       photo_url = $13,
       physical_details = $14
     where id = $1`,
    [
      id,
      code,
      numericCode,
      descriptionEs,
      input.description_en.trim() || descriptionEs,
      brand,
      category,
      input.weight_kg,
      input.width_cm,
      input.height_cm,
      input.depth_cm,
      input.expiry_date,
      input.photo_url,
      input.physical_details,
    ],
  );
  const product = await getProduct(id);
  if (!product) throw new Error("No se pudo actualizar el producto");
  return product;
}

export async function updateShelf(input: {
  id: string;
  name: string;
  width_cm: number;
  height_cm: number | null;
  length_cm: number | null;
  levels: number;
}): Promise<void> {
  await sql(
    `update shelves
     set name = $2, width_cm = $3, height_cm = $4, length_cm = $5, levels = $6
     where id = $1`,
    [
      input.id,
      input.name,
      input.width_cm,
      input.height_cm,
      input.length_cm,
      input.levels,
    ],
  );
}

export async function listProductLocations(
  productId: string,
): Promise<ProductLocation[]> {
  await ensureSeeded();

  const rackRows = await sql<{
    id: string;
    rack_name: string;
    position: number;
    level: number;
    quantity: number;
  }>(
    `select
       s.id,
       r.name as rack_name,
       s.position,
       s.level,
       pi.quantity
     from pallet_items pi
     join pallets p on p.id = pi.pallet_id
     join rack_slots s on s.id = p.slot_id
     join racks r on r.id = s.rack_id
     where pi.product_id = $1
     order by r.name, s.position, s.level`,
    [productId],
  );

  const shelfRows = await sql<{
    id: string;
    shelf_name: string;
    level: number;
    quantity: number;
  }>(
    `select
       si.id,
       sh.name as shelf_name,
       si.level,
       si.quantity
     from shelf_items si
     join shelves sh on sh.id = si.shelf_id
     where si.product_id = $1
     order by sh.sort_order, sh.name, si.level`,
    [productId],
  );

  return [
    ...rackRows.map((row) => ({
      id: `rack:${row.id}`,
      kind: "rack" as const,
      quantity: Number(row.quantity),
      label: `${row.rack_name} · P${row.position} · ${levelLabel(Number(row.level))}`,
    })),
    ...shelfRows.map((row) => ({
      id: `shelf:${row.id}`,
      kind: "shelf" as const,
      quantity: Number(row.quantity),
      label: `${row.shelf_name} · Nivel ${row.level}`,
    })),
  ];
}

export async function listMovementPage(input: {
  type: "todos" | "entrada" | "salida" | "interno";
  page: number;
  pageSize: number;
}): Promise<{
  items: Array<Movement & { product: Product }>;
  total: number;
  page: number;
  pageSize: number;
}> {
  await ensureSeeded();
  await ensureWarehouseSchema();
  const pageSize = input.pageSize;
  const where =
    input.type === "todos" ? "" : "where m.movement_type = $1";
  const countParams = input.type === "todos" ? [] : [input.type];
  const [countRow] = await sql<{ total: number }>(
    `select count(*)::int as total
     from movements m
     ${where}`,
    countParams,
  );
  const total = countRow?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, input.page), pages);
  const offset = (page - 1) * pageSize;
  const rows = await sql<Record<string, unknown>>(
    `select m.*, pr.code, pr.numeric_code, pr.description_es, pr.description_en, pr.brand, pr.category,
            pr.weight_kg, pr.width_cm, pr.height_cm, pr.depth_cm, pr.stock,
            pr.expiry_date, pr.photo_url, pr.physical_details, pr.created_at as product_created_at
     from movements m
     join products pr on pr.id = m.product_id
     ${where}
     order by m.created_at desc
     limit $${countParams.length + 1} offset $${countParams.length + 2}`,
    [...countParams, pageSize, offset],
  );
  return {
    items: rows.map(mapMovementRow),
    total,
    page,
    pageSize,
  };
}

function mapMovementRow(row: Record<string, unknown>): Movement & { product: Product } {
  return {
    id: String(row.id),
    movement_type: row.movement_type as Movement["movement_type"],
    product_id: String(row.product_id),
    quantity: Number(row.quantity),
    person_name: String(row.person_name),
    person_role: String(row.person_role),
    notes: String(row.notes ?? ""),
    location_label: String(row.location_label ?? ""),
    source_location_label:
      row.source_location_label == null
        ? null
        : String(row.source_location_label),
    dest_location_label:
      row.dest_location_label == null
        ? null
        : String(row.dest_location_label),
    created_at: asIso(row.created_at),
    inbound_kind: (row.inbound_kind as Movement["inbound_kind"]) ?? null,
    remito_fecha: asDateOnly(row.remito_fecha),
    remito_numero: row.remito_numero == null ? null : String(row.remito_numero),
    remito_detalle:
      row.remito_detalle == null ? null : String(row.remito_detalle),
    outbound_kind: (row.outbound_kind as Movement["outbound_kind"]) ?? null,
    cliente_nombre:
      row.cliente_nombre == null ? null : String(row.cliente_nombre),
    movimiento_comentario:
      row.movimiento_comentario == null
        ? null
        : String(row.movimiento_comentario),
    product: mapProduct({
      ...row,
      id: row.product_id,
      created_at: row.product_created_at,
    }),
  };
}

export async function listWarehousePositions(
  productId: string,
): Promise<WarehousePosition[]> {
  await ensureSeeded();
  await ensureWarehouseSchema();

  const rackRows = await sql<{
    slot_id: string;
    rack_name: string;
    position: number;
    level: number;
    quantity: number;
    pickup_priority: number | null;
  }>(
    `select
       s.id as slot_id,
       r.name as rack_name,
       s.position,
       s.level,
       coalesce(pi.quantity, 0)::int as quantity,
       pi.pickup_priority
     from rack_slots s
     join racks r on r.id = s.rack_id
     left join pallets p on p.slot_id = s.id
     left join pallet_items pi
       on pi.pallet_id = p.id and pi.product_id = $1
     order by r.name, s.position, s.level`,
    [productId],
  );

  const shelves = await sql<{
    id: string;
    name: string;
    levels: number;
  }>(
    "select id, name, levels from shelves order by sort_order, name",
  );
  const shelfQty = await sql<{
    shelf_id: string;
    level: number;
    quantity: number;
    pickup_priority: number | null;
  }>(
    "select shelf_id, level, quantity, pickup_priority from shelf_items where product_id = $1",
    [productId],
  );
  const qtyByShelfLevel = new Map(
    shelfQty.map((row) => [
      `${row.shelf_id}:${Number(row.level)}`,
      {
        quantity: Number(row.quantity),
        pickupPriority:
          row.pickup_priority == null ? null : Number(row.pickup_priority),
      },
    ]),
  );

  const shelfPositions: WarehousePosition[] = shelves.flatMap((shelf) =>
    Array.from({ length: Number(shelf.levels) }, (_, index) => {
      const level = index + 1;
      const stored = qtyByShelfLevel.get(`${shelf.id}:${level}`);
      return {
        id: `shelf:${shelf.id}:${level}`,
        kind: "shelf" as const,
        group: String(shelf.name),
        label: `Nivel ${level}`,
        quantity: stored?.quantity ?? 0,
        pickupPriority: stored?.pickupPriority ?? null,
      };
    }),
  );

  const playaRows = await sql<{
    pallet_number: string;
    quantity: number;
    pickup_priority: number | null;
  }>(
    `select pallet_number, quantity, pickup_priority
     from playa_items
     where product_id = $1
     order by pallet_number`,
    [productId],
  );

  return [
    ...rackRows.map((row) => ({
      id: `rack:${row.slot_id}`,
      kind: "rack" as const,
      group: String(row.rack_name),
      label: `P${row.position} · ${levelLabel(Number(row.level))}`,
      quantity: Number(row.quantity),
      pickupPriority:
        row.pickup_priority == null ? null : Number(row.pickup_priority),
    })),
    ...shelfPositions,
    ...playaRows.map((row) => ({
      id: `playa:${row.pallet_number}`,
      kind: "playa" as const,
      group: "Playa",
      label: `Pallet ${row.pallet_number}`,
      quantity: Number(row.quantity),
      pickupPriority:
        row.pickup_priority == null ? null : Number(row.pickup_priority),
    })),
  ];
}

async function adjustPositionStock(
  productId: string,
  position: WarehousePosition,
  delta: number,
): Promise<void> {
  if (position.kind === "rack") {
    const slotId = position.id.slice("rack:".length);
    const slots = await sql<{ id: string }>(
      "select id from rack_slots where id = $1",
      [slotId],
    );
    if (!slots[0]) throw new Error("La posición del rack no existe");

    const pallets = await sql<{ id: string }>(
      "select id from pallets where slot_id = $1",
      [slotId],
    );
    let palletId = pallets[0]?.id;
    if (!palletId) {
      if (delta <= 0) {
        throw new Error("Esa posición del rack no tiene este producto");
      }
      palletId = crypto.randomUUID();
      await sql(
        "insert into pallets (id, slot_id, label) values ($1, $2, $3)",
        [palletId, slotId, `${position.group} ${position.label}`],
      );
    }

    const items = await sql<{ id: string; quantity: number }>(
      "select id, quantity from pallet_items where pallet_id = $1 and product_id = $2",
      [palletId, productId],
    );
    const current = items[0] ? Number(items[0].quantity) : 0;
    const next = current + delta;
    if (next < 0) {
      throw new Error("No hay suficiente cantidad en esa ubicación");
    }
    if (!items[0]) {
      await sql(
        "insert into pallet_items (id, pallet_id, product_id, quantity) values ($1, $2, $3, $4)",
        [crypto.randomUUID(), palletId, productId, next],
      );
      return;
    }
    if (next === 0) {
      await sql("delete from pallet_items where id = $1", [items[0].id]);
      await sql(
        `delete from pallets
         where id = $1
           and not exists (
             select 1 from pallet_items where pallet_id = pallets.id
           )`,
        [palletId],
      );
      return;
    }
    await sql("update pallet_items set quantity = $2 where id = $1", [
      items[0].id,
      next,
    ]);
    return;
  }

  if (position.kind === "playa") {
    const palletNumber = position.id.slice("playa:".length).trim();
    if (!/^\d{1,12}$/.test(palletNumber)) {
      throw new Error("Ingresá el número de pallet");
    }
    const items = await sql<{ id: string; quantity: number }>(
      `select id, quantity from playa_items
       where pallet_number = $1 and product_id = $2`,
      [palletNumber, productId],
    );
    const current = items[0] ? Number(items[0].quantity) : 0;
    const next = current + delta;
    if (next < 0) {
      throw new Error("No hay suficiente cantidad en ese pallet de playa");
    }
    if (!items[0]) {
      if (next === 0) return;
      await sql(
        `insert into playa_items (id, pallet_number, product_id, quantity)
         values ($1, $2, $3, $4)`,
        [crypto.randomUUID(), palletNumber, productId, next],
      );
      return;
    }
    if (next === 0) {
      await sql("delete from playa_items where id = $1", [items[0].id]);
      return;
    }
    await sql("update playa_items set quantity = $2 where id = $1", [
      items[0].id,
      next,
    ]);
    return;
  }

  const match = /^shelf:(.+):(\d+)$/.exec(position.id);
  if (!match) throw new Error("La posición de estantería no es válida");
  const shelfId = match[1];
  const level = Number(match[2]);
  const shelves = await sql<{ id: string; levels: number }>(
    "select id, levels from shelves where id = $1",
    [shelfId],
  );
  if (!shelves[0] || level < 1 || level > Number(shelves[0].levels)) {
    throw new Error("La posición de estantería no existe");
  }

  const items = await sql<{ id: string; quantity: number }>(
    `select id, quantity from shelf_items
     where shelf_id = $1 and level = $2 and product_id = $3`,
    [shelfId, level, productId],
  );
  const current = items[0] ? Number(items[0].quantity) : 0;
  const next = current + delta;
  if (next < 0) {
    throw new Error("No hay suficiente cantidad en esa ubicación");
  }
  if (!items[0]) {
    if (next === 0) return;
    await sql(
      `insert into shelf_items (id, shelf_id, level, product_id, quantity)
       values ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), shelfId, level, productId, next],
    );
    return;
  }
  if (next === 0) {
    await sql("delete from shelf_items where id = $1", [items[0].id]);
    return;
  }
  await sql("update shelf_items set quantity = $2 where id = $1", [
    items[0].id,
    next,
  ]);
}

function placeLabel(position: WarehousePosition): string {
  return `${position.group} · ${position.label}`;
}

async function writePickupPriority(
  productId: string,
  locationId: string,
  priority: number,
): Promise<void> {
  if (locationId.startsWith("rack:")) {
    const slotId = locationId.slice("rack:".length);
    const updated = await sql<{ id: string }>(
      `update pallet_items
       set pickup_priority = $3
       where product_id = $1
         and pallet_id = (select id from pallets where slot_id = $2)
       returning id`,
      [productId, slotId, priority],
    );
    if (!updated[0]) throw new Error("Ese lugar del rack no tiene el producto");
    return;
  }
  if (locationId.startsWith("playa:")) {
    const palletNumber = locationId.slice("playa:".length);
    const updated = await sql<{ id: string }>(
      `update playa_items
       set pickup_priority = $3
       where product_id = $1 and pallet_number = $2
       returning id`,
      [productId, palletNumber, priority],
    );
    if (!updated[0]) throw new Error("Ese pallet de playa no tiene el producto");
    return;
  }
  const match = /^shelf:(.+):(\d+)$/.exec(locationId);
  if (!match) throw new Error("El lugar indicado no existe");
  const updated = await sql<{ id: string }>(
    `update shelf_items
     set pickup_priority = $4
     where product_id = $1 and shelf_id = $2 and level = $3
     returning id`,
    [productId, match[1], Number(match[2]), priority],
  );
  if (!updated[0]) throw new Error("Ese nivel de estantería no tiene el producto");
}

export async function setPickupPriorities(
  productId: string,
  priorities: Array<{ locationId: string; priority: number }>,
): Promise<WarehousePosition[]> {
  await ensureWarehouseSchema();
  const occupied = (await listWarehousePositions(productId)).filter(
    (position) => position.quantity > 0,
  );
  if (occupied.length < 2) {
    throw new Error(
      "La prioridad se asigna cuando el producto está en más de un lugar",
    );
  }
  if (priorities.length !== occupied.length) {
    throw new Error("Asigná un número a cada lugar del producto");
  }
  const occupiedIds = new Set(occupied.map((position) => position.id));
  const numbers = new Set<number>();
  for (const item of priorities) {
    if (!occupiedIds.has(item.locationId)) {
      throw new Error("Hay un lugar que no corresponde a este producto");
    }
    if (!Number.isInteger(item.priority) || item.priority < 1) {
      throw new Error("Usá números enteros desde 1");
    }
    numbers.add(item.priority);
  }
  if (numbers.size !== priorities.length) {
    throw new Error("Cada lugar tiene que tener un número distinto");
  }
  const expected = occupied.map((_, index) => index + 1).join(",");
  const actual = [...numbers].sort((a, b) => a - b).join(",");
  if (actual !== expected) {
    throw new Error("Los números tienen que ir del 1 en adelante, sin saltear");
  }
  for (const item of priorities) {
    await writePickupPriority(productId, item.locationId, item.priority);
  }
  return listWarehousePositions(productId);
}

export async function registerInternalMovement(input: {
  product_id: string;
  quantity: number;
  person_name: string;
  person_role: string;
  from_location_id: string;
  to_location_id: string;
}): Promise<void> {
  await ensureWarehouseSchema();
  const product = await getProduct(input.product_id);
  if (!product) throw new Error("Producto no encontrado");
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new Error("La cantidad debe ser positiva");
  }
  if (input.from_location_id === input.to_location_id) {
    throw new Error("El origen y el destino tienen que ser distintos");
  }
  const listed = await listWarehousePositions(input.product_id);
  const from = listed.find((item) => item.id === input.from_location_id);
  if (!from || from.quantity < input.quantity) {
    throw new Error("No hay suficiente cantidad en el lugar de origen");
  }
  const palletNumber = input.to_location_id.startsWith("playa:")
    ? input.to_location_id.slice("playa:".length).trim()
    : "";
  const to =
    listed.find((item) => item.id === input.to_location_id) ??
    (palletNumber
      ? {
          id: `playa:${palletNumber}`,
          kind: "playa" as const,
          group: "Playa",
          label: `Pallet ${palletNumber}`,
          quantity: 0,
          pickupPriority: null,
        }
      : undefined);
  if (!to) throw new Error("El destino no existe");
  await adjustPositionStock(input.product_id, from, -input.quantity);
  await adjustPositionStock(input.product_id, to, input.quantity);
  const sourceLabel = placeLabel(from);
  const destLabel = placeLabel(to);
  await sql(
    `insert into movements (
       id, movement_type, product_id, quantity, person_name, person_role,
       notes, location_label, source_location_label, dest_location_label
     ) values ($1,'interno',$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      crypto.randomUUID(),
      input.product_id,
      input.quantity,
      input.person_name,
      input.person_role,
      "Movimiento interno",
      `${sourceLabel} → ${destLabel}`,
      sourceLabel,
      destLabel,
    ],
  );
}

export async function registerMovement(input: {
  movement_type: "entrada" | "salida";
  product_id: string;
  quantity: number;
  person_name: string;
  person_role: string;
  notes: string;
  location_label: string;
  location_id?: string | null;
  inbound_kind?: string | null;
  remito_fecha?: string | null;
  remito_numero?: string | null;
  remito_detalle?: string | null;
  outbound_kind?: string | null;
  cliente_nombre?: string | null;
  movimiento_comentario?: string | null;
}): Promise<void> {
  await ensureWarehouseSchema();
  const product = await getProduct(input.product_id);
  if (!product) throw new Error("Producto no encontrado");
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new Error("La cantidad debe ser positiva");
  }

  if (input.movement_type === "salida" && product.stock < input.quantity) {
    throw new Error("Stock insuficiente para la salida");
  }
  if (product.stock < 0) {
    throw new Error("El saldo no puede quedar negativo");
  }

  let locationLabel = input.location_label.trim();
  const locationId = input.location_id?.trim() ?? "";
  if (locationId) {
    const listed = await listWarehousePositions(input.product_id);
    const palletNumber = locationId.startsWith("playa:")
      ? locationId.slice("playa:".length).trim()
      : "";
    const position =
      listed.find((item) => item.id === locationId) ??
      (palletNumber
        ? {
            id: `playa:${palletNumber}`,
            kind: "playa" as const,
            group: "Playa",
            label: `Pallet ${palletNumber}`,
            quantity: 0,
            pickupPriority: null,
          }
        : undefined);
    if (!position) throw new Error("La posición seleccionada no existe");
    if (
      input.movement_type === "salida" &&
      position.quantity < input.quantity
    ) {
      throw new Error("No hay suficiente cantidad en esa ubicación");
    }
    const delta =
      input.movement_type === "entrada" ? input.quantity : -input.quantity;
    await adjustPositionStock(input.product_id, position, delta);
    locationLabel = `${position.group} · ${position.label}`;
  }
  if (!locationLabel) {
    throw new Error("Seleccione una ubicación del producto");
  }

  const delta =
    input.movement_type === "entrada" ? input.quantity : -input.quantity;
  const updated = await sql<{ stock: number }>(
    `update products
     set stock = stock + $2
     where id = $1 and stock + $2 >= 0
     returning stock`,
    [input.product_id, delta],
  );
  if (!updated[0]) {
    throw new Error("El saldo no puede quedar negativo");
  }
  await sql(
    `insert into movements (
       id, movement_type, product_id, quantity, person_name, person_role,
       notes, location_label,
       inbound_kind, remito_fecha, remito_numero, remito_detalle,
       outbound_kind, cliente_nombre, movimiento_comentario
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      crypto.randomUUID(),
      input.movement_type,
      input.product_id,
      input.quantity,
      input.person_name,
      input.person_role,
      input.notes,
      locationLabel,
      input.inbound_kind ?? null,
      input.remito_fecha || null,
      input.remito_numero ?? null,
      input.remito_detalle ?? null,
      input.outbound_kind ?? null,
      input.cliente_nombre ?? null,
      input.movimiento_comentario ?? null,
    ],
  );
}

export async function listRoles() {
  await ensureSeeded();
  return sql<{ identity_sub: string; display_name: string; role: string }>(
    "select identity_sub, display_name, role from app_roles order by display_name",
  );
}

export async function upsertRole(input: {
  identity_sub: string;
  display_name: string;
  role: string;
}) {
  await sql(
    `insert into app_roles (identity_sub, display_name, role)
     values ($1, $2, $3)
     on conflict (identity_sub) do update
       set display_name = excluded.display_name,
           role = excluded.role,
           updated_at = now()`,
    [input.identity_sub, input.display_name, input.role],
  );
}
