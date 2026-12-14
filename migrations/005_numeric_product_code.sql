alter table products add column if not exists numeric_code text;

update products
set numeric_code = null
where numeric_code is not null
  and numeric_code !~ '^[0-9]{5}$';

with missing as (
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
  and bounds.max_code + missing.rn <= 99999;

create unique index if not exists idx_products_numeric_code on products (numeric_code);

alter table products drop constraint if exists products_numeric_code_format;
alter table products add constraint products_numeric_code_format
  check (numeric_code is null or numeric_code ~ '^[0-9]{5}$');

update products set stock = 0 where stock < 0;
