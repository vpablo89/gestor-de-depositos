create table if not exists app_users (
  id text primary key,
  email text not null unique,
  password_hash text not null,
  display_name text not null default '',
  role text not null check (role in ('administrador', 'propietario', 'responsable', 'operario', 'lectura')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_app_users_email on app_users (email);
