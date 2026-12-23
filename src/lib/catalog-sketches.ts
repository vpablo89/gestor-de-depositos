import { sql } from "@/lib/db";
import {
  DEFAULT_ELECTRODE_LENGTH_CM,
  isElectrodeText,
  parseElectrodeFromDescription,
} from "@/lib/electrodes";

export type CatalogSketch = {
  code: string;
  description: string;
  brand: string;
  category: string;
};

export const CATALOG_SKETCHES: CatalogSketch[] = [
  {
    code: "00776",
    description: "ELECTRODO CONARCO - E6013 - Ø3.25 - PUNTA AZUL",
    brand: "CONARCO",
    category: "Electrodos",
  },
  {
    code: "58364",
    description: "HIDROFUGO LIQUIDO × 20L - SINTEPLAST",
    brand: "SINTEPLAST",
    category: "Impermeabilizantes",
  },
  {
    code: "58377",
    description: "POTENCIADOR LATEX 20KG - SINTEPLAST",
    brand: "SINTEPLAST",
    category: "Impermeabilizantes",
  },
  {
    code: "58366",
    description: "LIGANTE VINILICO BALDE × 20KG - SINTEPLAST",
    brand: "SINTEPLAST",
    category: "Impermeabilizantes",
  },
  {
    code: "57470",
    description: "ELASTOMERO PARA REVOQUE PROYECTADO 20L",
    brand: "SIN MARCA",
    category: "Impermeabilizantes",
  },
  {
    code: "08090",
    description: "SIKA INERTOLTECH EMULSION CAJA × 18 LTS",
    brand: "SIKA",
    category: "Impermeabilizantes",
  },
  {
    code: "10103",
    description: "DESENCOFRANTE SIKA SEPAROL MADERA 20L",
    brand: "SIKA",
    category: "Químicos",
  },
  {
    code: "56197",
    description: "HIDROFUGO LIQUIDO × 5KG - SIKA 1 - SIKA",
    brand: "SIKA",
    category: "Impermeabilizantes",
  },
  {
    code: "08078",
    description: "HIDROFUGO LIQUIDO × 20LTS - SIKA 1 - SIKA",
    brand: "SIKA",
    category: "Impermeabilizantes",
  },
  {
    code: "08096",
    description: "MEMBRANA LIQ FIBRADA × 20KG - BLANCA - SIKAFILL",
    brand: "SIKA",
    category: "Impermeabilizantes",
  },
  {
    code: "09994",
    description: "SIKACIM LIGANTE VINILICO BALDE X 20L",
    brand: "SIKA",
    category: "Impermeabilizantes",
  },
  {
    code: "57162",
    description: "EMULSION LIGANTE LATEX × 20LTS - HOLCIM",
    brand: "HOLCIM",
    category: "Impermeabilizantes",
  },
  {
    code: "57158",
    description: "HIDROFUGO LIQUIDO × 20L - HOLCIM",
    brand: "HOLCIM",
    category: "Impermeabilizantes",
  },
  {
    code: "57481",
    description: "MEMBRANA LIQ FIBRADA BLANCO 20 KG KARTONSEC",
    brand: "KARTONSEC",
    category: "Impermeabilizantes",
  },
  {
    code: "56260",
    description: "PINT ASFALTICA 18LTS (SOLVENTADA) - KARTONSEC",
    brand: "KARTONSEC",
    category: "Impermeabilizantes",
  },
  {
    code: "56995",
    description: "EMULSION ASFALTICA 18LTS (CAJA) - KARTONSEC",
    brand: "KARTONSEC",
    category: "Impermeabilizantes",
  },
  {
    code: "56263",
    description: "PINT ASFALTICA 200LTS (SOLVENTADA) - KARTONSEC",
    brand: "KARTONSEC",
    category: "Impermeabilizantes",
  },
  {
    code: "56030",
    description: "TORNILLO T1 AGUJA (8 X 1/2)",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "09636",
    description: "TORNILLO T1 AGUJA (8 X 9/16)",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "09638",
    description: "TORNILLO T2 AGUJA (6 X 1)",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "09637",
    description: "TORNILLO T1 MECHA (8 X 1/2)",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "09627",
    description: "TORNILLO T1 MECHA (8 X 9/16)",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "56357",
    description: "TORNILLO T2 MECHA (6 X 1)",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "01238",
    description: "TORNILLO HEX MET/MET 14X2 P/MECHA C/ARAN",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "01237",
    description: "TORNILLO HEX MET/MET 14X21/2 P/MECHA C/ARAN",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "02157",
    description: "TORNILLO HEX MET/MET 14X3 P/MECHA C/ARAN",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "01239",
    description: "TORNILLO HEX MET/MET 14X4 P/MECHA C/ARAN",
    brand: "VARIAS",
    category: "Tornillos",
  },
  {
    code: "01240",
    description: "TORNILLO HEX MET/MET 14X5 P/MECHA C/ARAN",
    brand: "VARIAS",
    category: "Tornillos",
  },
];

let sketchesReady: Promise<void> | null = null;

export function ensureCatalogSketches(): Promise<void> {
  sketchesReady ??= insertMissingSketches().catch((error: unknown) => {
    sketchesReady = null;
    throw error;
  });
  return sketchesReady;
}

async function insertMissingSketches(): Promise<void> {
  await sql(
    "alter table products add column if not exists numeric_code text",
  );
  await sql(
    "alter table products add column if not exists detail text not null default ''",
  );
  await sql("alter table products add column if not exists presentation text");
  await sql("alter table products add column if not exists content_unit text");
  await sql(
    "alter table products add column if not exists content_amount double precision",
  );
  await sql(
    "alter table products add column if not exists electrode_diameter double precision",
  );
  await sql(
    "alter table products add column if not exists electrode_type text not null default ''",
  );
  await sql(
    "alter table products add column if not exists electrode_length_cm double precision",
  );

  const existing = await sql<{ code: string; numeric_code: string | null }>(
    "select code, numeric_code from products",
  );
  const known = new Set(
    existing.flatMap((row) =>
      [row.code, row.numeric_code].filter((value): value is string =>
        Boolean(value),
      ),
    ),
  );

  for (const sketch of CATALOG_SKETCHES) {
    if (known.has(sketch.code)) continue;
    const electrode = isElectrodeText(sketch.category, sketch.description)
      ? parseElectrodeFromDescription(sketch.description)
      : { diameter: null, type: "" };
    await sql(
      `insert into products (
         id, code, numeric_code, description_es, description_en, detail, brand, category,
         presentation, content_unit, content_amount, electrode_diameter, electrode_type,
         electrode_length_cm, stock, physical_details
       ) values ($1,$2,$3,$4,$5,'',$6,$7,null,null,null,$8,$9,$10,0,'')`,
      [
        crypto.randomUUID(),
        sketch.code,
        sketch.code,
        sketch.description,
        sketch.description,
        sketch.brand,
        sketch.category,
        electrode.diameter,
        electrode.type,
        electrode.diameter == null ? null : DEFAULT_ELECTRODE_LENGTH_CM,
      ],
    );
    known.add(sketch.code);
  }
}
