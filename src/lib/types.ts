export type AppRole =
  | "administrador"
  | "propietario"
  | "responsable"
  | "operario"
  | "lectura";

export type AppUser = {
  id: string;
  email: string;
  display_name: string;
  role: AppRole;
  created_at: string;
};

export type MovementType = "entrada" | "salida" | "interno";

export type ShelfKind = "standard" | "aerial";

export type ProductPresentation =
  | "caja"
  | "bolsa"
  | "lata"
  | "balde"
  | "bidon"
  | "tambor";

export type PresentationUnit = "unidades" | "kg" | "litros";

export type Product = {
  id: string;
  code: string;
  numeric_code: string;
  description_es: string;
  description_en: string;
  detail: string;
  brand: string;
  category: string;
  presentation: ProductPresentation | null;
  content_unit: PresentationUnit | null;
  content_amount: number | null;
  electrode_diameter: number | null;
  electrode_type: string;
  electrode_length_cm: number | null;
  weight_kg: number | null;
  width_cm: number | null;
  height_cm: number | null;
  depth_cm: number | null;
  stock: number;
  expiry_date: string | null;
  photo_url: string | null;
  physical_details: string;
  created_at: string;
};

export type Rack = {
  id: string;
  name: string;
  orientation: string;
  positions: number;
  levels: number;
};

export type RackSlot = {
  id: string;
  rack_id: string;
  position: number;
  level: number;
};

export type Pallet = {
  id: string;
  slot_id: string;
  label: string;
};

export type PalletItem = {
  id: string;
  pallet_id: string;
  product_id: string;
  quantity: number;
};

export type Shelf = {
  id: string;
  name: string;
  kind: ShelfKind;
  width_cm: number;
  height_cm: number | null;
  length_cm: number | null;
  levels: number;
  sort_order: number;
};

export type ShelfItem = {
  id: string;
  shelf_id: string;
  level: number;
  product_id: string;
  quantity: number;
};

export type InboundKind = "proveedor" | "inicial" | "otro";
export type OutboundKind =
  | "ferreteria"
  | "cliente"
  | "sucursal"
  | "consumo_interno"
  | "otro";

export type ProductLocation = {
  id: string;
  label: string;
  kind: "rack" | "shelf";
  quantity: number;
};

export type WarehousePosition = {
  id: string;
  kind: "rack" | "shelf" | "playa";
  group: string;
  label: string;
  quantity: number;
  pickupPriority: number | null;
};

export type Movement = {
  id: string;
  movement_number: number;
  movement_type: MovementType;
  product_id: string;
  quantity: number;
  person_name: string;
  person_role: string;
  notes: string;
  location_label: string;
  source_location_label: string | null;
  dest_location_label: string | null;
  created_at: string;
  inbound_kind: InboundKind | null;
  proveedor_nombre: string | null;
  remito_fecha: string | null;
  remito_numero: string | null;
  remito_detalle: string | null;
  related_movement_id: string | null;
  outbound_kind: OutboundKind | null;
  cliente_nombre: string | null;
  movimiento_comentario: string | null;
};

export type SlotOccupancy = {
  slot: RackSlot;
  pallet: Pallet | null;
  items: Array<PalletItem & { product: Product }>;
};

export type MetricsSummary = {
  totalProducts: number;
  totalStock: number;
  entradas: number;
  salidas: number;
  occupancyPercent: number;
  topSalidas: Array<{ product: Product; quantity: number }>;
  bottomSalidas: Array<{ product: Product; quantity: number }>;
  monthly: Array<{ month: string; entradas: number; salidas: number }>;
  byProductMonthly: Array<{
    productCode: string;
    productName: string;
    entradas: number;
    salidas: number;
  }>;
  expiring: Product[];
  averages: {
    avgEntradas: number;
    avgSalidas: number;
    salidaSharePercent: number;
  };
};
