do $$
declare
  field record;
begin
  for field in
    select *
    from (values
      ('institutional_news', 'is_featured'),
      ('official_documents', 'is_featured'),
      ('public_services', 'is_featured'),
      ('community_posts', 'is_pinned')
    ) as boolean_fields(table_name, column_name)
  loop
    if exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = field.table_name
        and column_name = field.column_name
        and data_type = 'integer'
    ) then
      execute format(
        'alter table public.%I alter column %I drop default',
        field.table_name, field.column_name
      );
      execute format(
        'alter table public.%I alter column %I type boolean using %I <> 0',
        field.table_name, field.column_name, field.column_name
      );
      execute format(
        'alter table public.%I alter column %I set default false',
        field.table_name, field.column_name
      );
    end if;
  end loop;
end;
$$;
