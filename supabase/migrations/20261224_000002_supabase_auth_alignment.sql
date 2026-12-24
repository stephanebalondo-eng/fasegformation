create extension if not exists pgcrypto;

alter table public.administrative_users
  add column if not exists auth_user_id uuid;

alter table public.administrative_users
  alter column password_hash drop not null;

create unique index if not exists administrative_users_auth_user_id_idx
  on public.administrative_users(auth_user_id);

create unique index if not exists administrative_users_email_lower_idx
  on public.administrative_users(lower(email));

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'administrative_users_auth_user_id_fkey'
      and conrelid = 'public.administrative_users'::regclass
  ) then
    alter table public.administrative_users
      add constraint administrative_users_auth_user_id_fkey
      foreign key (auth_user_id) references auth.users(id) on delete cascade;
  end if;
end;
$$;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'name'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'participant_name'
  ) then
    alter table public.enrollments rename column name to participant_name;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'email'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'participant_email'
  ) then
    alter table public.enrollments rename column email to participant_email;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'phone'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'participant_phone'
  ) then
    alter table public.enrollments rename column phone to participant_phone;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'enrollments' and column_name = 'reference'
  ) then
    alter table public.enrollments alter column reference drop not null;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'payments' and column_name = 'payment_method'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'payments' and column_name = 'method'
  ) then
    alter table public.payments rename column payment_method to method;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'payments' and column_name = 'provider_reference'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'payments' and column_name = 'reference'
  ) then
    alter table public.payments rename column provider_reference to reference;
  end if;
end;
$$;

create unique index if not exists enrollments_formation_email_idx
  on public.enrollments(formation_id, lower(participant_email));

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'formations'
      and column_name = 'modules_json' and data_type = 'jsonb'
  ) then
    alter table public.formations alter column modules_json drop default;
    alter table public.formations alter column modules_json type text using modules_json::text;
    alter table public.formations alter column modules_json set default '[]';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'audit_events'
      and column_name = 'metadata_json' and data_type = 'jsonb'
  ) then
    alter table public.audit_events alter column metadata_json drop default;
    alter table public.audit_events alter column metadata_json type text using metadata_json::text;
    alter table public.audit_events alter column metadata_json set default '{}';
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'institutional_news'
      and column_name = 'is_featured' and data_type = 'boolean'
  ) then
    alter table public.institutional_news alter column is_featured drop default;
    alter table public.institutional_news alter column is_featured type integer
      using case when is_featured then 1 else 0 end;
    alter table public.institutional_news alter column is_featured set default 0;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'official_documents'
      and column_name = 'is_featured' and data_type = 'boolean'
  ) then
    alter table public.official_documents alter column is_featured drop default;
    alter table public.official_documents alter column is_featured type integer
      using case when is_featured then 1 else 0 end;
    alter table public.official_documents alter column is_featured set default 0;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'public_services'
      and column_name = 'is_featured' and data_type = 'boolean'
  ) then
    alter table public.public_services alter column is_featured drop default;
    alter table public.public_services alter column is_featured type integer
      using case when is_featured then 1 else 0 end;
    alter table public.public_services alter column is_featured set default 0;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'community_posts'
      and column_name = 'is_pinned' and data_type = 'boolean'
  ) then
    alter table public.community_posts alter column is_pinned drop default;
    alter table public.community_posts alter column is_pinned type integer
      using case when is_pinned then 1 else 0 end;
    alter table public.community_posts alter column is_pinned set default 0;
  end if;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  profile jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.administrative_users (
    id, auth_user_id, email, nom, postnom, prenom, telephone, status, role
  )
  values (
    gen_random_uuid()::text,
    new.id,
    coalesce(new.email, ''),
    coalesce(profile ->> 'nom', ''),
    coalesce(profile ->> 'postnom', ''),
    coalesce(profile ->> 'prenom', ''),
    coalesce(profile ->> 'telephone', ''),
    'pending',
    null
  )
  on conflict (auth_user_id) do update
    set email = excluded.email,
        updated_at = now();

  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'on_auth_user_created'
      and tgrelid = 'auth.users'::regclass
      and not tgisinternal
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row execute function public.handle_new_auth_user();
  end if;
end;
$$;
