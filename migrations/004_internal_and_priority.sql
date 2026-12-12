alter table pallet_items add column if not exists pickup_priority integer;
alter table shelf_items add column if not exists pickup_priority integer;
alter table playa_items add column if not exists pickup_priority integer;

alter table movements add column if not exists source_location_label text;
alter table movements add column if not exists dest_location_label text;

alter table movements drop constraint if exists movements_movement_type_check;
alter table movements add constraint movements_movement_type_check
  check (movement_type in ('entrada', 'salida', 'interno'));
