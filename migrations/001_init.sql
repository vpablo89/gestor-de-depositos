create table if not exists products (
  id text primary key,
  code text not null unique,
  description_es text not null,
  description_en text not null,
  brand text not null default '',
  category text not null default '',
  weight_kg double precision,
  width_cm double precision,
  height_cm double precision,
  depth_cm double precision,
  stock integer not null default 0 check (stock >= 0),
  expiry_date date,
  photo_url text,
  physical_details text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists racks (
  id text primary key,
  name text not null,
  orientation text not null,
  positions integer not null default 16,
  levels integer not null default 3
);

create table if not exists rack_slots (
  id text primary key,
  rack_id text not null references racks(id) on delete cascade,
  position integer not null check (position between 1 and 16),
  level integer not null check (level between 1 and 3),
  unique (rack_id, position, level)
);

create table if not exists pallets (
  id text primary key,
  slot_id text not null unique references rack_slots(id) on delete cascade,
  label text not null default ''
);

create table if not exists pallet_items (
  id text primary key,
  pallet_id text not null references pallets(id) on delete cascade,
  product_id text not null references products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  unique (pallet_id, product_id)
);

create table if not exists shelves (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('standard', 'aerial')),
  width_cm double precision not null default 120,
  height_cm double precision,
  length_cm double precision,
  levels integer not null default 4 check (levels >= 1),
  sort_order integer not null default 0
);

create table if not exists shelf_items (
  id text primary key,
  shelf_id text not null references shelves(id) on delete cascade,
  level integer not null check (level >= 1),
  product_id text not null references products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  unique (shelf_id, level, product_id)
);

create table if not exists movements (
  id text primary key,
  movement_type text not null check (movement_type in ('entrada', 'salida')),
  product_id text not null references products(id),
  quantity integer not null check (quantity > 0),
  person_name text not null,
  person_role text not null default '',
  notes text not null default '',
  location_label text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists app_roles (
  identity_sub text primary key,
  display_name text not null default '',
  role text not null check (role in ('administrador', 'propietario', 'responsable', 'operario', 'lectura')),
  updated_at timestamptz not null default now()
);

create table if not exists app_meta (
  key text primary key,
  value text not null
);

create index if not exists idx_movements_created_at on movements (created_at desc);
create index if not exists idx_movements_product on movements (product_id, created_at desc);
create index if not exists idx_products_expiry on products (expiry_date);
create index if not exists idx_products_category on products (category);
