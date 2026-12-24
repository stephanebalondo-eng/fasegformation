create extension if not exists pgcrypto;

create table if not exists public.administrative_users (
  id text primary key,
  email text not null,
  nom text not null,
  postnom text not null,
  prenom text not null,
  telephone text not null,
  password_hash text not null,
  role text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by text references public.administrative_users(id),
  constraint administrative_users_email_unique unique (email),
  constraint administrative_users_role_check check (role is null or role in (
    'ministre','vice_ministre','dircab','secretaire','charge_formation','formateur',
    'communication','tresorier','responsable_pedagogique','responsable_technique'
  )),
  constraint administrative_users_status_check check (status in ('pending','active','disabled')),
  constraint administrative_users_active_role_check check (status <> 'active' or role is not null)
);

create table if not exists public.sessions (
  token_hash text primary key,
  user_id text not null references public.administrative_users(id) on delete cascade,
  expires_at bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists sessions_user_idx on public.sessions(user_id);
create index if not exists sessions_expiry_idx on public.sessions(expires_at);

create table if not exists public.password_reset_tokens (
  token_hash text primary key,
  user_id text not null references public.administrative_users(id) on delete cascade,
  expires_at bigint not null,
  created_at timestamptz not null default now()
);
create index if not exists password_reset_expiry_idx on public.password_reset_tokens(expires_at);

create table if not exists public.formations (
  id text primary key,
  code text not null,
  title text not null,
  description text not null default '',
  starts_on date,
  ends_on date,
  capacity integer not null default 0 check (capacity >= 0),
  fee_cents integer not null default 0 check (fee_cents >= 0),
  registration_fee_cents integer not null default 0 check (registration_fee_cents >= 0),
  currency text not null default 'CDF',
  duration_text text not null default '',
  schedule_text text not null default '',
  location text not null default '',
  delivery_mode text not null default 'in_person',
  modules_json jsonb not null default '[]'::jsonb,
  status text not null default 'draft',
  created_by text references public.administrative_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint formations_code_unique unique (code),
  constraint formations_currency_check check (currency in ('CDF','USD')),
  constraint formations_delivery_check check (delivery_mode in ('in_person','online','hybrid')),
  constraint formations_status_check check (status in ('draft','published','archived'))
);

create table if not exists public.enrollments (
  id text primary key,
  reference text not null,
  formation_id text not null references public.formations(id) on delete restrict,
  selected_module text not null default '',
  name text not null,
  email text not null,
  phone text not null,
  status text not null default 'pending',
  privacy_consent_at timestamptz,
  whatsapp_consent_at timestamptz,
  whatsapp_notification_status text not null default 'not_requested',
  whatsapp_notification_message_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enrollments_reference_unique unique (reference),
  constraint enrollments_status_check check (status in ('pending','confirmed','cancelled','completed','refunded')),
  constraint enrollments_whatsapp_status_check check (whatsapp_notification_status in ('not_requested','accepted','unavailable','failed'))
);

create table if not exists public.payments (
  id text primary key,
  enrollment_id text not null references public.enrollments(id) on delete cascade,
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null default 'CDF',
  status text not null default 'pending',
  payment_method text not null default '',
  provider_reference text not null default '',
  received_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_currency_check check (currency in ('CDF','USD')),
  constraint payments_status_check check (status in ('pending','paid','failed','refunded','cancelled'))
);

create table if not exists public.audit_events (
  id text primary key,
  actor_id text references public.administrative_users(id),
  action text not null,
  entity text not null,
  entity_id text,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_actor_date_idx on public.audit_events(actor_id, created_at desc);

create table if not exists public.activities (
  id text primary key,
  reference text not null,
  title text not null,
  activity_type text not null,
  description text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text not null,
  target_audience text not null default '',
  status text not null default 'draft',
  created_by text not null references public.administrative_users(id),
  approved_by text references public.administrative_users(id),
  submitted_at timestamptz,
  approved_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint activities_reference_unique unique (reference),
  constraint activities_type_check check (activity_type in ('conference','workshop','training','competition','campaign','visit','meeting','other')),
  constraint activities_status_check check (status in ('draft','pending_review','approved','in_progress','completed','cancelled','archived')),
  constraint activities_dates_check check (ends_at > starts_at)
);

create table if not exists public.initiatives (
  id text primary key,
  reference text not null,
  initiative_type text not null,
  title text not null,
  thematic_area text not null,
  objective text not null,
  description text not null default '',
  responsible text not null,
  starts_on date not null,
  ends_on date not null,
  progress_percentage integer not null default 0 check (progress_percentage between 0 and 100),
  status text not null default 'draft',
  created_by text not null references public.administrative_users(id),
  approved_by text references public.administrative_users(id),
  submitted_at timestamptz,
  approved_at timestamptz,
  completed_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint initiatives_reference_unique unique (reference),
  constraint initiatives_type_check check (initiative_type in ('program','project')),
  constraint initiatives_area_check check (thematic_area in ('education','entrepreneurship','partnerships','communication','innovation','institutional','other')),
  constraint initiatives_status_check check (status in ('draft','pending_review','approved','in_progress','paused','completed','cancelled','archived')),
  constraint initiatives_dates_check check (ends_on >= starts_on)
);

create table if not exists public.partners (
  id text primary key,
  reference text not null,
  organization text not null,
  partner_type text not null,
  country text not null default '',
  website text not null default '',
  contact_name text not null default '',
  contact_email text not null default '',
  contact_phone text not null default '',
  scope text not null,
  notes text not null default '',
  status text not null default 'prospect',
  last_contact_on date,
  next_follow_up_on date,
  created_by text not null references public.administrative_users(id),
  approved_by text references public.administrative_users(id),
  activated_at timestamptz,
  closed_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint partners_reference_unique unique (reference),
  constraint partners_type_check check (partner_type in ('public_institution','private_company','university','ngo','association','international_organization','other')),
  constraint partners_status_check check (status in ('prospect','in_discussion','agreement_pending','active','closed','archived')),
  constraint partners_follow_up_check check (next_follow_up_on is null or last_contact_on is null or next_follow_up_on >= last_contact_on)
);

create table if not exists public.participation_calls (
  id text primary key,
  reference text not null,
  call_type text not null,
  title text not null,
  summary text not null,
  description text not null,
  eligibility text not null,
  instructions text not null,
  opens_on date not null,
  closes_on date not null,
  status text not null default 'draft',
  created_by text not null references public.administrative_users(id),
  approved_by text references public.administrative_users(id),
  submitted_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  closed_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calls_reference_unique unique (reference),
  constraint calls_type_check check (call_type in ('participation','candidature','competition','scholarship','event','other')),
  constraint calls_status_check check (status in ('draft','pending_review','published','closed','archived')),
  constraint calls_dates_check check (closes_on >= opens_on)
);

create table if not exists public.call_applications (
  id text primary key,
  reference text not null,
  call_id text not null references public.participation_calls(id) on delete restrict,
  full_name text not null,
  email text not null,
  phone text not null,
  organization text not null default '',
  motivation text not null,
  privacy_consented_at timestamptz not null,
  status text not null default 'submitted',
  reviewed_by text references public.administrative_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_reference_unique unique (reference),
  constraint applications_unique unique (call_id, email),
  constraint applications_status_check check (status in ('submitted','reviewing','shortlisted','accepted','declined'))
);

create table if not exists public.institutional_news (
  id text primary key,
  reference text not null,
  slug text not null,
  category text not null,
  title text not null,
  summary text not null,
  body text not null,
  status text not null default 'draft',
  is_featured boolean not null default false,
  created_by text not null references public.administrative_users(id),
  approved_by text references public.administrative_users(id),
  submitted_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint news_reference_unique unique (reference),
  constraint news_slug_unique unique (slug),
  constraint news_category_check check (category in ('communique','decision','event','initiative','partnership','formation','other')),
  constraint news_status_check check (status in ('draft','pending_review','published','archived'))
);

create table if not exists public.official_documents (
  id text primary key,
  reference text not null,
  slug text not null,
  document_type text not null,
  title text not null,
  summary text not null,
  document_body text not null,
  issuing_authority text not null default '',
  document_number text not null default '',
  effective_date date,
  status text not null default 'draft',
  is_featured boolean not null default false,
  created_by text not null references public.administrative_users(id),
  approved_by text references public.administrative_users(id),
  submitted_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_reference_unique unique (reference),
  constraint documents_slug_unique unique (slug),
  constraint documents_type_check check (document_type in ('law','decree','order','decision','report','guide','press_release','other')),
  constraint documents_status_check check (status in ('draft','pending_review','published','archived'))
);

create table if not exists public.public_services (
  id text primary key,
  reference text not null,
  slug text not null,
  service_category text not null,
  title text not null,
  summary text not null,
  process_description text not null,
  required_documents text not null default '',
  processing_time text not null default '',
  fee_text text not null default '',
  contact_channel text not null default '',
  status text not null default 'draft',
  is_featured boolean not null default false,
  created_by text not null references public.administrative_users(id),
  approved_by text references public.administrative_users(id),
  submitted_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint services_reference_unique unique (reference),
  constraint services_slug_unique unique (slug),
  constraint services_category_check check (service_category in ('administrative','entrepreneurship','training','partnership','legal','other')),
  constraint services_status_check check (status in ('draft','pending_review','published','archived'))
);

create table if not exists public.community_posts (
  id text primary key,
  reference text not null,
  post_type text not null,
  title text not null,
  content text not null,
  status text not null default 'draft',
  is_pinned boolean not null default false,
  created_by text not null references public.administrative_users(id),
  approved_by text references public.administrative_users(id),
  submitted_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint community_posts_reference_unique unique (reference),
  constraint community_posts_type_check check (post_type in ('activity','announcement','highlight','moment','event')),
  constraint community_posts_status_check check (status in ('draft','pending_review','published','archived'))
);

create table if not exists public.community_post_reactions (
  post_id text not null references public.community_posts(id) on delete cascade,
  visitor_key text not null,
  reaction_type text not null default 'like',
  created_at timestamptz not null default now(),
  primary key (post_id, visitor_key)
);

create table if not exists public.community_comments (
  id text primary key,
  post_id text not null references public.community_posts(id) on delete cascade,
  author_name text not null,
  author_email text not null,
  comment_text text not null,
  status text not null default 'pending',
  privacy_consented_at timestamptz not null,
  moderated_by text references public.administrative_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint community_comments_status_check check (status in ('pending','approved','rejected','archived'))
);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare r record;
begin
  for r in
    select table_name
    from information_schema.columns
    where table_schema = 'public'
      and column_name = 'updated_at'
      and table_name in (
        'administrative_users','formations','enrollments','payments','activities','initiatives','partners',
        'participation_calls','call_applications','institutional_news','official_documents','public_services',
        'community_posts','community_comments'
      )
  loop
    execute format(
      'drop trigger if exists set_updated_at on public.%I; create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      r.table_name, r.table_name
    );
  end loop;
end;
$$;

alter table public.administrative_users enable row level security;
alter table public.sessions enable row level security;
alter table public.password_reset_tokens enable row level security;
alter table public.formations enable row level security;
alter table public.enrollments enable row level security;
alter table public.payments enable row level security;
alter table public.audit_events enable row level security;
alter table public.activities enable row level security;
alter table public.initiatives enable row level security;
alter table public.partners enable row level security;
alter table public.participation_calls enable row level security;
alter table public.call_applications enable row level security;
alter table public.institutional_news enable row level security;
alter table public.official_documents enable row level security;
alter table public.public_services enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_post_reactions enable row level security;
alter table public.community_comments enable row level security;
