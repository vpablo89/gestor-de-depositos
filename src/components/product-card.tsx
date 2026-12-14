"use client";

import type { Product } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { t } from "@/lib/labels";

export function ProductCard({
  product,
  lang = "es",
}: {
  product: Product;
  lang?: "es" | "en";
}) {
  const description =
    lang === "es" ? product.description_es : product.description_en;
  const altDescription =
    lang === "es" ? product.description_en : product.description_es;
  const dims = [product.width_cm, product.height_cm, product.depth_cm]
    .filter((v) => v != null)
    .join(" × ");

  const expiredSoon =
    product.expiry_date &&
    new Date(product.expiry_date).getTime() - Date.now() <
      60 * 24 * 60 * 60 * 1000;

  return (
    <article className="group overflow-hidden rounded-3xl border border-[#d7e4e7] bg-white shadow-[0_12px_40px_rgba(11,29,34,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_20px_50px_rgba(11,29,34,0.12)]">
      <div className="relative aspect-[4/3] overflow-hidden bg-[#e8f1f3]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={product.photo_url ?? "/placeholder-product.svg"}
          alt={description}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          <Badge className="bg-[#0b1d22]/85 text-white backdrop-blur">
            {product.numeric_code}
          </Badge>
          {expiredSoon ? (
            <Badge className="bg-[#c45c26] text-white">Vence pronto</Badge>
          ) : null}
        </div>
      </div>
      <div className="space-y-3 p-4">
        <div>
          <h3 className="font-heading text-lg leading-snug text-[#0b1d22]">
            {description}
          </h3>
          <p className="text-sm text-[#5d7479]">{altDescription}</p>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <dt className="text-[#7a9095]">{t("stock", lang)}</dt>
            <dd className="font-medium text-[#0b1d22]">{product.stock}</dd>
          </div>
          <div>
            <dt className="text-[#7a9095]">{t("brand", lang)}</dt>
            <dd className="font-medium text-[#0b1d22]">{product.brand || "—"}</dd>
          </div>
          <div>
            <dt className="text-[#7a9095]">{t("weight", lang)}</dt>
            <dd className="font-medium text-[#0b1d22]">
              {product.weight_kg != null ? `${product.weight_kg} kg` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[#7a9095]">{t("dimensions", lang)}</dt>
            <dd className="font-medium text-[#0b1d22]">
              {dims ? `${dims} cm` : "—"}
            </dd>
          </div>
        </dl>
        <p className="text-xs leading-relaxed text-[#5d7479]">
          <span className="font-medium text-[#1f6f78]">
            {t("physical", lang)}:{" "}
          </span>
          {product.physical_details || "Sin detalles"}
        </p>
      </div>
    </article>
  );
}
