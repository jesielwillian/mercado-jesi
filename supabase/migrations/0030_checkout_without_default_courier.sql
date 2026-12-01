-- Mercado Jesi | Corrige o checkout quando a base possui um gatilho legado
-- que exige um entregador padrão ativo para inserir pedidos de entrega.
--
-- O projeto já permite atribuir o entregador manualmente pela tela de pedidos
-- (ação update_courier). Portanto, a ausência de entregador padrão não deve
-- impedir a criação do pedido. Removemos SOMENTE gatilhos da tabela orders cuja
-- própria função contém a mensagem específica desse bloqueio legado.
-- Nenhum outro gatilho de pedidos é alterado.

do $$
declare
  v_trigger record;
  v_removed integer := 0;
begin
  for v_trigger in
    select t.tgname
      from pg_trigger t
      join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      join pg_proc p on p.oid = t.tgfoid
      join pg_namespace pn on pn.oid = p.pronamespace
     where n.nspname = 'public'
       and c.relname = 'orders'
       and not t.tgisinternal
       and pn.nspname = 'public'
       and p.prosrc ilike '%Entregador padrão não encontrado ou inativo%'
  loop
    execute format('drop trigger %I on public.orders', v_trigger.tgname);
    v_removed := v_removed + 1;
    raise notice 'Gatilho legado removido de public.orders: %', v_trigger.tgname;
  end loop;

  if v_removed = 0 then
    raise notice 'Nenhum gatilho legado com a validação de entregador padrão foi encontrado. Nenhum outro gatilho foi alterado.';
  end if;
end;
$$;

-- Os pedidos de entrega sem entregador ficam como "Não atribuído" na gestão
-- de pedidos. A equipe deve selecionar um perfil de entregador ativo e salvar
-- os dados da entrega antes de iniciar o rastreamento GPS.
