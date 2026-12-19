-- Búsqueda híbrida del RAG (spec.md §5 y §8, fase 2).
--
-- buscar_fragmentos(query_embedding, query_text, k) combina dos rankings con Reciprocal Rank
-- Fusion (RRF, constante 60):
--   1. semántico: distancia coseno entre el embedding de la consulta (voyage-4, input_type
--      "query") y el de cada fragmento (índice hnsw);
--   2. léxico: ts_rank del texto en español contra tsv (índice gin). La consulta se arma con
--      plainto_tsquery (el texto del usuario nunca es sintaxis) y sus términos se unen con OR:
--      una pregunta completa casi nunca contiene todas sus palabras en un mismo fragmento, y
--      ts_rank ya premia a los que coinciden con más términos.
-- Cada ranking aporta 1 / (60 + posición); un fragmento que aparece en ambos suma los dos.
-- Se toman 4·k candidatos de cada ranking y se devuelven los k mejores fusionados.
--
-- fragmentos_rag no tiene políticas de RLS: solo la service_role (backend) ejecuta esta RPC.

create function public.buscar_fragmentos(
  query_embedding extensions.vector(1024),
  query_text text,
  k integer default 5
)
returns table (
  fragmento_id uuid,
  slug text,
  titulo text,
  fuente_url text,
  seccion text,
  contenido text,
  puntaje double precision,
  rango_semantico integer,
  rango_lexico integer
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if k is null or k < 1 or k > 20 then
    raise exception 'k fuera de rango (1 a 20)' using errcode = '22023';
  end if;

  return query
  with semantico as (
    select f.id, row_number() over (order by f.embedding operator(extensions.<=>) query_embedding)::integer as rango
    from public.fragmentos_rag f
    order by f.embedding operator(extensions.<=>) query_embedding
    limit k * 4
  ),
  consulta as (
    select nullif(
      replace(plainto_tsquery('spanish', coalesce(query_text, ''))::text, ' & ', ' | '),
      ''
    )::tsquery as q
  ),
  lexico as (
    select f.id, row_number() over (order by ts_rank(f.tsv, c.q) desc)::integer as rango
    from public.fragmentos_rag f, consulta c
    where f.tsv @@ c.q
    order by ts_rank(f.tsv, c.q) desc
    limit k * 4
  ),
  fusion as (
    select
      coalesce(s.id, l.id) as id,
      coalesce(1.0 / (60 + s.rango), 0) + coalesce(1.0 / (60 + l.rango), 0) as puntaje,
      s.rango as rango_semantico,
      l.rango as rango_lexico
    from semantico s
    full outer join lexico l on l.id = s.id
  )
  select
    f.id,
    d.slug,
    d.titulo,
    d.fuente_url,
    f.seccion,
    f.contenido,
    fu.puntaje::double precision,
    fu.rango_semantico,
    fu.rango_lexico
  from fusion fu
  join public.fragmentos_rag f on f.id = fu.id
  join public.documentos_rag d on d.id = f.documento_id
  order by fu.puntaje desc, f.id
  limit k;
end;
$$;

revoke all on function public.buscar_fragmentos(extensions.vector, text, integer) from public, anon, authenticated;
grant execute on function public.buscar_fragmentos(extensions.vector, text, integer) to service_role;
