import { ensureCatalogSketches } from "@/lib/catalog-sketches";
import { sql } from "@/lib/db";
import { ensureNumericCodes } from "@/lib/product-codes";

function id(prefix: string, n: number | string) {
  return `${prefix}-${n}`;
}

const SAMPLE_PRODUCT_IDS = [
  "prod-1",
  "prod-2",
  "prod-3",
  "prod-4",
  "prod-5",
  "prod-6",
  "prod-7",
  "prod-8",
] as const;

const SAMPLE_PRODUCT_CODES = [
  "ALM-001",
  "ALM-002",
  "ALM-003",
  "ALM-004",
  "ALM-005",
  "ALM-006",
  "ALM-007",
  "ALM-008",
] as const;

async function removeOffCatalogSampleProducts(): Promise<void> {
  const done = await sql<{ value: string }>(
    "select value from app_meta where key = $1",
    ["sample_products_removed"],
  );
  if (done[0]?.value === "1") return;

  const sample = await sql<{ id: string }>(
    `select id from products
     where id in (${SAMPLE_PRODUCT_IDS.map((_, i) => `$${i + 1}`).join(", ")})
        or code in (${SAMPLE_PRODUCT_CODES.map((_, i) => `$${SAMPLE_PRODUCT_IDS.length + i + 1}`).join(", ")})`,
    [...SAMPLE_PRODUCT_IDS, ...SAMPLE_PRODUCT_CODES],
  );
  const ids = sample.map((row) => row.id);
  if (ids.length > 0) {
    const placeholders = ids.map((_, i) => `$${i + 1}`).join(", ");
    await sql(
      `delete from movements where product_id in (${placeholders})`,
      ids,
    );
    await sql(`delete from products where id in (${placeholders})`, ids);
    await sql(
      `delete from pallets
       where not exists (
         select 1 from pallet_items where pallet_id = pallets.id
       )`,
    );
  }

  await sql(
    `insert into app_meta (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    ["sample_products_removed", "1"],
  );
}

export async function ensureSeeded(): Promise<void> {
  const meta = await sql<{ value: string }>(
    "select value from app_meta where key = $1",
    ["seeded"],
  );
  if (meta[0]?.value === "1") {
    await ensureNumericCodes();
    await removeOffCatalogSampleProducts();
    await ensureCatalogSketches();
    return;
  }

  const racks = [
    { id: "rack-este", name: "Rack Este", orientation: "este" },
    { id: "rack-oeste", name: "Rack Oeste", orientation: "oeste" },
  ];

  for (const rack of racks) {
    await sql(
      `insert into racks (id, name, orientation, positions, levels)
       values ($1, $2, $3, 16, 3)
       on conflict (id) do nothing`,
      [rack.id, rack.name, rack.orientation],
    );
    for (let position = 1; position <= 16; position++) {
      for (let level = 1; level <= 3; level++) {
        await sql(
          `insert into rack_slots (id, rack_id, position, level)
           values ($1, $2, $3, $4)
           on conflict (id) do nothing`,
          [id(`slot-${rack.id}`, `${position}-${level}`), rack.id, position, level],
        );
      }
    }
  }

  const shelves = [
    {
      id: "shelf-std-1",
      name: "Estantería A",
      kind: "standard",
      width: 180,
      height: 220,
      length: null,
      levels: 5,
      order: 1,
    },
    {
      id: "shelf-std-2",
      name: "Estantería B",
      kind: "standard",
      width: 160,
      height: 200,
      length: null,
      levels: 4,
      order: 2,
    },
    {
      id: "shelf-air-1",
      name: "Aérea 1",
      kind: "aerial",
      width: 240,
      height: null,
      length: 120,
      levels: 1,
      order: 3,
    },
    {
      id: "shelf-air-2",
      name: "Aérea 2",
      kind: "aerial",
      width: 200,
      height: null,
      length: 100,
      levels: 1,
      order: 4,
    },
    {
      id: "shelf-air-3",
      name: "Aérea 3",
      kind: "aerial",
      width: 220,
      height: null,
      length: 110,
      levels: 1,
      order: 5,
    },
  ];

  for (const shelf of shelves) {
    await sql(
      `insert into shelves (id, name, kind, width_cm, height_cm, length_cm, levels, sort_order)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (id) do nothing`,
      [
        shelf.id,
        shelf.name,
        shelf.kind,
        shelf.width,
        shelf.height,
        shelf.length,
        shelf.levels,
        shelf.order,
      ],
    );
  }

  await sql(
    `insert into app_roles (identity_sub, display_name, role)
     values ($1, $2, $3)
     on conflict (identity_sub) do nothing`,
    ["dev-user", "Usuario demo", "administrador"],
  );

  await sql(
    `insert into app_meta (key, value) values ($1, $2)
     on conflict (key) do update set value = excluded.value`,
    ["seeded", "1"],
  );
  await ensureNumericCodes();
  await removeOffCatalogSampleProducts();
  await ensureCatalogSketches();
}
