import { sql } from "@/lib/db";

export function normalizeNumericCode(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{1,5}$/.test(trimmed)) return null;
  return trimmed.padStart(5, "0");
}

let numericCodesReady: Promise<void> | null = null;

export function ensureNumericCodes(): Promise<void> {
  numericCodesReady ??= assignNumericCodes().catch((error: unknown) => {
    numericCodesReady = null;
    throw error;
  });
  return numericCodesReady;
}

async function assignNumericCodes(): Promise<void> {
  await sql("alter table products add column if not exists numeric_code text");
  await sql(
    `update products
     set numeric_code = null
     where numeric_code is not null
       and numeric_code !~ '^[0-9]{5}$'`,
  );

  const missing = await sql<{ count: number }>(
    `select count(*)::int as count
     from products
     where numeric_code is null`,
  );
  if ((missing[0]?.count ?? 0) > 0) {
    const updated = await sql<{ id: string }>(
      `with missing as (
         select id, row_number() over (order by code, id) as rn
         from products
         where numeric_code is null
       ),
       bounds as (
         select coalesce(max(numeric_code::int), 0) as max_code
         from products
         where numeric_code ~ '^[0-9]{5}$'
       )
       update products p
       set numeric_code = lpad((bounds.max_code + missing.rn)::text, 5, '0')
       from missing, bounds
       where p.id = missing.id
         and bounds.max_code + missing.rn <= 99999
       returning p.id`,
    );
    if (updated.length !== (missing[0]?.count ?? 0)) {
      throw new Error("No quedan códigos numéricos disponibles");
    }
  }

  await sql("drop index if exists idx_products_numeric_code");
  await sql(
    "create index if not exists idx_products_numeric_code on products (numeric_code)",
  );
  await sql(
    "alter table products drop constraint if exists products_numeric_code_format",
  );
  await sql(
    `alter table products add constraint products_numeric_code_format
     check (numeric_code is null or numeric_code ~ '^[0-9]{5}$')`,
  );
  await sql("update products set stock = 0 where stock < 0");
}

export async function nextNumericCode(): Promise<string> {
  await ensureNumericCodes();
  const rows = await sql<{ next_code: number }>(
    `select coalesce(max(numeric_code::int), 0) + 1 as next_code
     from products
     where numeric_code ~ '^[0-9]{5}$'`,
  );
  const next = Number(rows[0]?.next_code ?? 1);
  if (!Number.isInteger(next) || next < 1 || next > 99999) {
    throw new Error("No quedan códigos numéricos disponibles");
  }
  return String(next).padStart(5, "0");
}
