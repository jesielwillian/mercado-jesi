-- Permite remover contas da equipe sem apagar os registros históricos.
-- Todas as referências a profiles passam a preservar a linha histórica e
-- limpar apenas o vínculo com a conta removida.
do $$
declare
  fk record;
  column_name text;
begin
  for fk in
    select c.oid, c.conrelid, c.conname, c.conkey
    from pg_constraint c
    join pg_class referenced_table on referenced_table.oid = c.confrelid
    join pg_namespace referenced_schema on referenced_schema.oid = referenced_table.relnamespace
    where c.contype = 'f'
      and referenced_schema.nspname = 'public'
      and referenced_table.relname = 'profiles'
      and c.connamespace = 'public'::regnamespace
  loop
    if array_length(fk.conkey, 1) <> 1 then
      raise exception 'A migração de exclusão encontrou uma FK composta para profiles: %', fk.conname;
    end if;

    select a.attname into column_name
    from pg_attribute a
    where a.attrelid = fk.conrelid and a.attnum = fk.conkey[1];

    execute format('alter table %s drop constraint %I', fk.conrelid::regclass, fk.conname);
    execute format('alter table %s alter column %I drop not null', fk.conrelid::regclass, column_name);
    execute format(
      'alter table %s add constraint %I foreign key (%I) references public.profiles(id) on delete set null',
      fk.conrelid::regclass, fk.conname, column_name
    );
  end loop;
end;
$$;
