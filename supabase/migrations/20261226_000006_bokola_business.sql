create table if not exists public.bokola_business_registrations (
  id text primary key,
  reference text not null,
  nom text not null,
  postnom text not null,
  prenom text not null,
  matricule text not null,
  academic_level text not null,
  promotion text not null,
  email text not null default '',
  phone text not null,
  whatsapp_phone text not null default '',
  business_name text not null,
  activity_category text not null,
  activity_description text not null,
  products_services text not null,
  location_on_campus text not null,
  operating_days text not null,
  start_year integer not null,
  status text not null default 'pending',
  privacy_consent_at timestamptz not null,
  verified_by text references public.administrative_users(id),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bokola_reference_unique unique (reference),
  constraint bokola_matricule_unique unique (matricule),
  constraint bokola_academic_level_check check (
    academic_level in ('licence1','licence2','licence3','master1','master2','autre')
  ),
  constraint bokola_activity_category_check check (
    activity_category in ('alimentation','vetements','informatique','beaute','papeterie','artisanat','services','autre')
  ),
  constraint bokola_status_check check (status in ('pending','verified','archived')),
  constraint bokola_start_year_check check (start_year >= 2000 and start_year <= extract(year from now()))
);

create index if not exists bokola_business_status_created_idx
  on public.bokola_business_registrations (status, created_at desc);

create index if not exists bokola_business_category_idx
  on public.bokola_business_registrations (activity_category);

alter table public.bokola_business_registrations enable row level security;
