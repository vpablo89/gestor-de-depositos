/** Traducciones de etiquetas de interfaz EN → ES */
export const LABELS = {
  code: { en: "Code", es: "Código" },
  description: { en: "Description", es: "Descripción" },
  stock: { en: "Stock", es: "Existencias" },
  brand: { en: "Brand", es: "Marca" },
  category: { en: "Category", es: "Categoría" },
  weight: { en: "Weight", es: "Peso" },
  dimensions: { en: "Dimensions", es: "Medidas" },
  expiry: { en: "Expiry date", es: "Vencimiento" },
  physical: { en: "Physical details", es: "Detalles físicos" },
  inbound: { en: "Inbound", es: "Entrada" },
  outbound: { en: "Outbound", es: "Salida" },
  rack: { en: "Rack", es: "Rack" },
  shelf: { en: "Shelf", es: "Estantería" },
  aerial: { en: "Overhead shelf", es: "Estantería aérea" },
  floor: { en: "Floor", es: "Piso" },
  level: { en: "Level", es: "Nivel" },
  pallet: { en: "Pallet", es: "Pallet" },
  person: { en: "Person in charge", es: "Persona a cargo" },
  date: { en: "Date", es: "Fecha" },
  metrics: { en: "Metrics", es: "Métricas" },
  warehouse: { en: "Warehouse", es: "Depósito" },
} as const;

export type LabelKey = keyof typeof LABELS;

export function t(key: LabelKey, lang: "es" | "en" = "es"): string {
  return LABELS[key][lang];
}

export function levelLabel(level: number, lang: "es" | "en" = "es"): string {
  if (level === 1) return lang === "es" ? "Piso" : "Floor";
  if (level === 2) return lang === "es" ? "2do nivel" : "2nd level";
  if (level === 3) return lang === "es" ? "3er nivel" : "3rd level";
  return lang === "es" ? `Nivel ${level}` : `Level ${level}`;
}
