import { readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const ROOT =
  "https://www.hierrosmaldonado.com.ar/productos/ferreter-a-hierros-maldonado.html";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const PAGE_LIMIT = 96;

function decode(value) {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, num) =>
      String.fromCodePoint(Number.parseInt(num, 10)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNav(html) {
  const start = html.indexOf('class="li-item level1 nav-2-1');
  const end = html.indexOf('class="li-item level1 nav-2-2');
  const chunk = html.slice(start, end > start ? end : start + 1);
  const links = [];
  const re =
    /href="(https:\/\/www\.hierrosmaldonado\.com\.ar\/productos\/[^"]+)"[^>]*>\s*<span>([^<]+)<\/span>/g;
  for (const match of chunk.matchAll(re)) {
    const url = match[1].replace(/&amp;/g, "&").replace(/\/$/, "");
    const label = decode(match[2]);
    if (!links.some((link) => link.url === url)) links.push({ url, label });
  }
  if (!links.some((link) => link.url === ROOT)) {
    links.unshift({ url: ROOT, label: "Ferretería" });
  }
  return links;
}

function categoryPath(url, links) {
  const matches = links.filter((link) => {
    if (link.url === url) return true;
    const prefix = link.url.replace(/\.html$/, "/");
    return url.startsWith(prefix);
  });
  matches.sort((a, b) => a.url.length - b.url.length);
  const labels = [];
  for (const link of matches) {
    if (!labels.includes(link.label)) labels.push(link.label);
  }
  return labels.join(" / ") || "Ferretería";
}

function parseProducts(html) {
  const products = [];
  const seen = new Set();
  const blocks = html.split('<li class="item product product-item');
  for (const block of blocks.slice(1)) {
    const sku = block.match(/name="sku" value="([^"]+)"/);
    const name = block.match(
      /product-name-list product-item-link">\s*([^<]+)/,
    );
    if (!sku || !name) continue;
    const code = decode(sku[1]);
    const description = decode(name[1]);
    if (!code || !description || description.includes("{{{")) continue;
    if (seen.has(code)) continue;
    seen.add(code);
    const brandBlock = block.match(
      /class="attr-manufacturer">([\s\S]*?)<\/span>/,
    );
    let brand = "";
    if (brandBlock) {
      const alt = brandBlock[1].match(/alt="([^"]+)"/);
      brand = decode(alt ? alt[1] : brandBlock[1].replace(/<[^>]+>/g, ""));
    }
    const image = block.match(/\ssrc="(https:\/\/[^"]+)"/);
    const photo = image
      ? decode(image[1]).split("?")[0]
      : null;
    products.push({ code, description, brand, photo });
  }
  return products;
}

async function fetchText(url) {
  let lastError = "sin respuesta";
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": UA,
          Accept: "text/html",
        },
        redirect: "follow",
      });
      const text = await response.text();
      if (response.ok && !text.includes("Backend fetch failed")) return text;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
  }
  throw new Error(`${url} (${lastError})`);
}

async function crawlListing(baseUrl) {
  const products = [];
  const seenPages = new Set();
  let pageSize = 0;
  for (let page = 1; page <= 400; page++) {
    const html = await fetchText(
      `${baseUrl}?product_list_limit=${PAGE_LIMIT}&p=${page}`,
    );
    const batch = parseProducts(html);
    if (batch.length === 0) break;
    if (page === 1) pageSize = batch.length;
    const signature = batch.map((item) => item.code).join("\n");
    if (seenPages.has(signature)) break;
    seenPages.add(signature);
    products.push(...batch);
    if (batch.length < pageSize) break;
  }
  return products;
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run()),
  );
  return results;
}

async function collectCatalog() {
  const home = await fetchText(ROOT);
  const links = parseNav(home);
  if (links.length < 2) throw new Error("No se encontró el menú de Ferretería");
  console.log(`rubros ${links.length}`);
  const ordered = [...links].sort(
    (a, b) => b.url.split("/").length - a.url.split("/").length,
  );
  const byCode = new Map();
  let done = 0;
  await mapPool(ordered, 3, async (link) => {
    const category = categoryPath(link.url, links);
    const products = await crawlListing(link.url);
    for (const product of products) {
      const current = byCode.get(product.code);
      if (!current || category.length > current.category.length) {
        byCode.set(product.code, { ...product, category });
      }
    }
    done += 1;
    console.log(
      `${done}/${ordered.length} ${category} +${products.length} total ${byCode.size}`,
    );
  });
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}

async function insertProducts(products) {
  const db = new PGlite(".pglite");
  try {
    await db.query("begin");
    let inserted = 0;
    for (const product of products) {
      const result = await db.query(
        `insert into products (
           id, code, description_es, description_en, brand, category,
           weight_kg, width_cm, height_cm, depth_cm, stock, expiry_date,
           photo_url, physical_details
         ) values ($1,$2,$3,$4,$5,$6,null,null,null,null,0,null,$7,'')
         on conflict (code) do update set
           description_es = excluded.description_es,
           description_en = excluded.description_en,
           brand = excluded.brand,
           category = excluded.category,
           photo_url = excluded.photo_url
         returning (xmax = 0) as inserted`,
        [
          randomUUID(),
          product.code,
          product.description,
          "",
          product.brand,
          product.category,
          product.photo,
        ],
      );
      if (result.rows[0]?.inserted === true) inserted += 1;
    }
    await db.query(
      "alter table products add column if not exists numeric_code text",
    );
    await db.query(
      `with missing as (
         select id, row_number() over (order by code, id) as rn
         from products
         where numeric_code is null or numeric_code !~ '^[0-9]{5}$'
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
         and bounds.max_code + missing.rn <= 99999`,
    );
    await db.query("commit");
    const count = await db.query(
      "select count(*)::int as total from products where category like 'Ferretería%'",
    );
    return { inserted, total: count.rows[0].total };
  } catch (error) {
    await db.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    await db.close();
  }
}

if (process.argv.includes("--check")) {
  const html = await readFile(join(tmpdir(), "hm-ferreteria.html"), "utf8");
  const links = parseNav(html);
  const sample = links.find((link) => link.url.includes("cintas-metricas"));
  console.log("links", links.length);
  console.log(sample ? categoryPath(sample.url, links) : "sin cintas");
  const products = parseProducts(html);
  console.log("page1", products.length, products[0]);
} else {
  const catalog = await collectCatalog();
  const file = join(tmpdir(), "hm-ferreteria-products.json");
  await writeFile(file, JSON.stringify(catalog));
  console.log(`catalogo ${catalog.length} archivo ${file}`);
  const result = await insertProducts(catalog);
  console.log(`insertados ${result.inserted} ferreteria ${result.total}`);
}
