alter table movements add column if not exists movement_number integer;

with ordered as (
  select id, row_number() over (order by created_at asc, id asc) as n
  from movements
)
update movements as m
set movement_number = ordered.n
from ordered
where m.id = ordered.id
  and m.movement_number is null;

create sequence if not exists movements_movement_number_seq;

select setval(
  'movements_movement_number_seq',
  coalesce((select max(movement_number) from movements), 1),
  (select max(movement_number) is not null from movements)
);

create unique index if not exists idx_movements_movement_number
  on movements (movement_number);
