create table if not exists playa_items (
  id text primary key,
  pallet_number text not null,
  product_id text not null references products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  unique (pallet_number, product_id)
);
