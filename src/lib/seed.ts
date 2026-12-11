import { sql } from "@/lib/db";

function id(prefix: string, n: number | string) {
  return `${prefix}-${n}`;
}

const SAMPLE_PRODUCTS = [
  {
    code: "ALM-001",
    es: "Aceite de oliva extra virgen 5L",
    en: "Extra virgin olive oil 5L",
    brand: "Campo Verde",
    category: "Aceites",
    weight: 4.6,
    w: 18,
    h: 32,
    d: 18,
    stock: 48,
    expiry: "2027-03-15",
    photo:
      "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&h=400&fit=crop",
    details: "Bidón PET, apilable, frágil al impacto lateral",
  },
  {
    code: "ALM-002",
    es: "Arroz largo fino 1kg",
    en: "Long grain rice 1kg",
    brand: "Molinos del Sur",
    category: "Granos",
    weight: 1.02,
    w: 12,
    h: 22,
    d: 6,
    stock: 220,
    expiry: "2026-11-01",
    photo:
      "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&h=400&fit=crop",
    details: "Bolsa laminada, sensible a humedad",
  },
  {
    code: "ALM-003",
    es: "Harina 000 25kg",
    en: "Wheat flour 000 25kg",
    brand: "Molinos del Sur",
    category: "Harinas",
    weight: 25,
    w: 45,
    h: 70,
    d: 20,
    stock: 36,
    expiry: "2026-08-20",
    photo:
      "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?w=400&h=400&fit=crop",
    details: "Saco de papel kraft, requiere pallet seco",
  },
  {
    code: "ALM-004",
    es: "Azúcar blanca 1kg",
    en: "White sugar 1kg",
    brand: "Dulce Norte",
    category: "Endulzantes",
    weight: 1,
    w: 10,
    h: 18,
    d: 6,
    stock: 180,
    expiry: "2028-01-10",
    photo:
      "https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?w=400&h=400&fit=crop",
    details: "Paquete cartonado, estable",
  },
  {
    code: "ALM-005",
    es: "Leche entera UHT 1L",
    en: "Whole UHT milk 1L",
    brand: "Lácteos Pampeanos",
    category: "Lácteos",
    weight: 1.05,
    w: 7,
    h: 20,
    d: 7,
    stock: 96,
    expiry: "2026-04-05",
    photo:
      "https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400&h=400&fit=crop",
    details: "Tetra Pak, evitar aplastamiento",
  },
  {
    code: "ALM-006",
    es: "Detergente industrial 20L",
    en: "Industrial detergent 20L",
    brand: "LimpiaPro",
    category: "Limpieza",
    weight: 21,
    w: 30,
    h: 40,
    d: 28,
    stock: 24,
    expiry: "2027-12-01",
    photo:
      "https://images.unsplash.com/photo-1583947215259-38e31be8751f?w=400&h=400&fit=crop",
    details: "Bidón HDPE, etiqueta de seguridad",
  },
  {
    code: "ALM-007",
    es: "Caja de tornillos M8",
    en: "Box of M8 screws",
    brand: "FerreMax",
    category: "Ferretería",
    weight: 5.5,
    w: 25,
    h: 15,
    d: 20,
    stock: 40,
    expiry: null,
    photo:
      "https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?w=400&h=400&fit=crop",
    details: "Caja metálica, peso concentrado",
  },
  {
    code: "ALM-008",
    es: "Papel higiénico x12",
    en: "Toilet paper 12-pack",
    brand: "SuaveHogar",
    category: "Higiene",
    weight: 2.1,
    w: 40,
    h: 25,
    d: 20,
    stock: 64,
    expiry: null,
    photo:
      "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=400&h=400&fit=crop",
    details: "Pack plástico, voluminoso",
  },
] as const;

export async function ensureSeeded(): Promise<void> {
  const meta = await sql<{ value: string }>(
    "select value from app_meta where key = $1",
    ["seeded"],
  );
  if (meta[0]?.value === "1") return;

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

  for (let i = 0; i < SAMPLE_PRODUCTS.length; i++) {
    const p = SAMPLE_PRODUCTS[i];
    await sql(
      `insert into products (
         id, code, description_es, description_en, brand, category,
         weight_kg, width_cm, height_cm, depth_cm, stock, expiry_date,
         photo_url, physical_details
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       on conflict (id) do nothing`,
      [
        id("prod", i + 1),
        p.code,
        p.es,
        p.en,
        p.brand,
        p.category,
        p.weight,
        p.w,
        p.h,
        p.d,
        p.stock,
        p.expiry,
        p.photo,
        p.details,
      ],
    );
  }

  const palletPlacements: Array<{
    rack: string;
    position: number;
    level: number;
    label: string;
    items: Array<{ product: number; qty: number }>;
  }> = [
    {
      rack: "rack-este",
      position: 1,
      level: 1,
      label: "P-E01-1",
      items: [
        { product: 1, qty: 12 },
        { product: 2, qty: 20 },
      ],
    },
    {
      rack: "rack-este",
      position: 2,
      level: 1,
      label: "P-E02-1",
      items: [{ product: 3, qty: 8 }],
    },
    {
      rack: "rack-este",
      position: 5,
      level: 2,
      label: "P-E05-2",
      items: [{ product: 5, qty: 36 }],
    },
    {
      rack: "rack-este",
      position: 8,
      level: 3,
      label: "P-E08-3",
      items: [{ product: 4, qty: 40 }],
    },
    {
      rack: "rack-oeste",
      position: 1,
      level: 1,
      label: "P-O01-1",
      items: [{ product: 6, qty: 10 }],
    },
    {
      rack: "rack-oeste",
      position: 4,
      level: 2,
      label: "P-O04-2",
      items: [
        { product: 7, qty: 15 },
        { product: 8, qty: 12 },
      ],
    },
    {
      rack: "rack-oeste",
      position: 12,
      level: 1,
      label: "P-O12-1",
      items: [{ product: 2, qty: 50 }],
    },
  ];

  for (const placement of palletPlacements) {
    const slotId = id(
      `slot-${placement.rack}`,
      `${placement.position}-${placement.level}`,
    );
    const palletId = id("pallet", placement.label);
    await sql(
      `insert into pallets (id, slot_id, label) values ($1, $2, $3)
       on conflict (id) do nothing`,
      [palletId, slotId, placement.label],
    );
    for (const item of placement.items) {
      await sql(
        `insert into pallet_items (id, pallet_id, product_id, quantity)
         values ($1, $2, $3, $4)
         on conflict (id) do nothing`,
        [
          id("pi", `${placement.label}-${item.product}`),
          palletId,
          id("prod", item.product),
          item.qty,
        ],
      );
    }
  }

  const shelfPlacements = [
    { shelf: "shelf-std-1", level: 1, product: 4, qty: 30 },
    { shelf: "shelf-std-1", level: 2, product: 2, qty: 40 },
    { shelf: "shelf-std-1", level: 3, product: 8, qty: 16 },
    { shelf: "shelf-std-2", level: 1, product: 7, qty: 10 },
    { shelf: "shelf-std-2", level: 2, product: 1, qty: 8 },
    { shelf: "shelf-air-1", level: 1, product: 6, qty: 4 },
    { shelf: "shelf-air-2", level: 1, product: 3, qty: 6 },
    { shelf: "shelf-air-3", level: 1, product: 5, qty: 24 },
  ];

  for (const item of shelfPlacements) {
    await sql(
      `insert into shelf_items (id, shelf_id, level, product_id, quantity)
       values ($1, $2, $3, $4, $5)
       on conflict (id) do nothing`,
      [
        id("si", `${item.shelf}-${item.level}-${item.product}`),
        item.shelf,
        item.level,
        id("prod", item.product),
        item.qty,
      ],
    );
  }

  const now = Date.now();
  const movements = [
    {
      type: "entrada",
      product: 1,
      qty: 24,
      person: "Ana Gómez",
      role: "responsable",
      daysAgo: 45,
      loc: "Rack Este P1 N1",
    },
    {
      type: "salida",
      product: 1,
      qty: 12,
      person: "Luis Pérez",
      role: "operario",
      daysAgo: 30,
      loc: "Rack Este P1 N1",
    },
    {
      type: "entrada",
      product: 2,
      qty: 100,
      person: "Ana Gómez",
      role: "responsable",
      daysAgo: 40,
      loc: "Estantería A N2",
    },
    {
      type: "salida",
      product: 2,
      qty: 40,
      person: "María Ruiz",
      role: "operario",
      daysAgo: 20,
      loc: "Estantería A N2",
    },
    {
      type: "salida",
      product: 2,
      qty: 25,
      person: "Luis Pérez",
      role: "operario",
      daysAgo: 8,
      loc: "Rack Oeste P12 N1",
    },
    {
      type: "entrada",
      product: 5,
      qty: 120,
      person: "Carlos Vidal",
      role: "propietario",
      daysAgo: 35,
      loc: "Aérea 3",
    },
    {
      type: "salida",
      product: 5,
      qty: 48,
      person: "María Ruiz",
      role: "operario",
      daysAgo: 12,
      loc: "Rack Este P5 N2",
    },
    {
      type: "entrada",
      product: 3,
      qty: 20,
      person: "Ana Gómez",
      role: "responsable",
      daysAgo: 25,
      loc: "Rack Este P2 N1",
    },
    {
      type: "salida",
      product: 3,
      qty: 6,
      person: "Luis Pérez",
      role: "operario",
      daysAgo: 5,
      loc: "Aérea 2",
    },
    {
      type: "salida",
      product: 8,
      qty: 20,
      person: "María Ruiz",
      role: "operario",
      daysAgo: 3,
      loc: "Estantería A N3",
    },
    {
      type: "entrada",
      product: 7,
      qty: 30,
      person: "Ana Gómez",
      role: "responsable",
      daysAgo: 18,
      loc: "Estantería B N1",
    },
    {
      type: "salida",
      product: 4,
      qty: 50,
      person: "Luis Pérez",
      role: "operario",
      daysAgo: 15,
      loc: "Rack Este P8 N3",
    },
    {
      type: "salida",
      product: 6,
      qty: 4,
      person: "María Ruiz",
      role: "operario",
      daysAgo: 2,
      loc: "Aérea 1",
    },
    {
      type: "entrada",
      product: 8,
      qty: 40,
      person: "Carlos Vidal",
      role: "propietario",
      daysAgo: 10,
      loc: "Estantería A N3",
    },
  ] as const;

  for (let i = 0; i < movements.length; i++) {
    const m = movements[i];
    const created = new Date(now - m.daysAgo * 24 * 60 * 60 * 1000).toISOString();
    await sql(
      `insert into movements (
         id, movement_type, product_id, quantity, person_name, person_role,
         notes, location_label, created_at
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       on conflict (id) do nothing`,
      [
        id("mov", i + 1),
        m.type,
        id("prod", m.product),
        m.qty,
        m.person,
        m.role,
        "Datos de ejemplo",
        m.loc,
        created,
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
}
