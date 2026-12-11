import { sql } from "@/lib/db";
import { levelLabel } from "@/lib/labels";
import { ensureSeeded } from "@/lib/seed";
import type {
  MetricsSummary,
  Movement,
  Product,
  ProductLocation,
  Rack,
  Shelf,
  SlotOccupancy,
} from "@/lib/types";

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
    description_es: String(row.description_es),
    description_en: String(row.description_en),
    brand: String(row.brand ?? ""),
    category: String(row.category ?? ""),
    weight_kg: row.weight_kg == null ? null : Number(row.weight_kg),
    width_cm: row.width_cm == null ? null : Number(row.width_cm),
    height_cm: row.height_cm == null ? null : Number(row.height_cm),
    depth_cm: row.depth_cm == null ? null : Number(row.depth_cm),
    stock: Number(row.stock ?? 0),
    expiry_date: asDateOnly(row.expiry_date),
    photo_url: row.photo_url == null ? null : String(row.photo_url),
    physical_details: String(row.physical_details ?? ""),
    created_at: asIso(row.created_at),
  };
}

export async function listProducts(search = ""): Promise<Product[]> {
  await ensureSeeded();
  const q = search.trim();
  if (!q) {
    const rows = await sql<Record<string, unknown>>(
      "select * from products order by code",
    );
    return rows.map(mapProduct);
  }
  const like = `%${q}%`;
  const rows = await sql<Record<string, unknown>>(
    `select * from products
     where code ilike $1
        or description_es ilike $1
        or description_en ilike $1
        or brand ilike $1
        or category ilike $1
     order by code`,
    [like],
  );
  return rows.map(mapProduct);
}

export async function getProduct(id: string): Promise<Product | null> {
  await ensureSeeded();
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
            pr.code, pr.description_es, pr.description_en, pr.brand, pr.category,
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
            pr.code, pr.description_es, pr.description_en, pr.brand, pr.category,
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
  const rows = await sql<Record<string, unknown>>(
    `select m.*, pr.code, pr.description_es, pr.description_en, pr.brand, pr.category,
            pr.weight_kg, pr.width_cm, pr.height_cm, pr.depth_cm, pr.stock,
            pr.expiry_date, pr.photo_url, pr.physical_details, pr.created_at as product_created_at
     from movements m
     join products pr on pr.id = m.product_id
     order by m.created_at desc
     limit $1`,
    [limit],
  );
  return rows.map((row) => ({
    id: String(row.id),
    movement_type: row.movement_type as Movement["movement_type"],
    product_id: String(row.product_id),
    quantity: Number(row.quantity),
    person_name: String(row.person_name),
    person_role: String(row.person_role),
    notes: String(row.notes ?? ""),
    location_label: String(row.location_label ?? ""),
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
  }));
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
  description_es: string;
  description_en: string;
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
  const id = crypto.randomUUID();
  await sql(
    `insert into products (
       id, code, description_es, description_en, brand, category,
       weight_kg, width_cm, height_cm, depth_cm, stock, expiry_date,
       photo_url, physical_details
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      id,
      input.code,
      input.description_es,
      input.description_en,
      input.brand,
      input.category,
      input.weight_kg,
      input.width_cm,
      input.height_cm,
      input.depth_cm,
      input.stock,
      input.expiry_date,
      input.photo_url,
      input.physical_details,
    ],
  );
  const product = await getProduct(id);
  if (!product) throw new Error("No se pudo crear el producto");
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

export async function registerMovement(input: {
  movement_type: "entrada" | "salida";
  product_id: string;
  quantity: number;
  person_name: string;
  person_role: string;
  notes: string;
  location_label: string;
  inbound_kind?: string | null;
  remito_fecha?: string | null;
  remito_numero?: string | null;
  remito_detalle?: string | null;
  outbound_kind?: string | null;
  cliente_nombre?: string | null;
  movimiento_comentario?: string | null;
}): Promise<void> {
  const product = await getProduct(input.product_id);
  if (!product) throw new Error("Producto no encontrado");
  if (input.quantity <= 0) throw new Error("La cantidad debe ser positiva");
  if (!input.location_label.trim()) {
    throw new Error("Seleccione una ubicación del producto");
  }

  if (input.movement_type === "salida" && product.stock < input.quantity) {
    throw new Error("Stock insuficiente para la salida");
  }

  const nextStock =
    input.movement_type === "entrada"
      ? product.stock + input.quantity
      : product.stock - input.quantity;

  await sql("update products set stock = $2 where id = $1", [
    input.product_id,
    nextStock,
  ]);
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
      input.location_label,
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
