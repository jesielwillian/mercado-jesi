-- Reaplica as permissões necessárias para a vitrine pública.
-- A página inicial consulta somente a view storefront_products.
grant usage on schema public to anon, authenticated;
grant select on table public.storefront_products to anon, authenticated;

comment on view public.storefront_products is
  'Catálogo público: somente produtos ativos e campos necessários à vitrine.';
