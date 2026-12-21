alter table products add column if not exists electrode_diameter double precision;
alter table products add column if not exists electrode_type text not null default '';
alter table products add column if not exists electrode_length_cm double precision;

alter table products drop constraint if exists products_code_key;
drop index if exists idx_products_numeric_code;
create index if not exists idx_products_numeric_code on products (numeric_code);
create index if not exists idx_products_code on products (lower(code));
