-- buscar_fragmentos sin embedding (spec.md §8: "si Voyage falla, solo full text").
--
-- Con query_embedding nulo, la distancia coseno es nula para todos los fragmentos y el ranking
-- semántico ordenaba al azar, colando fragmentos sin relación. Ahora ese ranking queda vacío y
-- la fusión usa solo el léxico. El resto de la función no cambia; los permisos se conservan
-- (create or replace mantiene el revoke a public/anon/authenticated y el grant a service_role).

create or replace function public.buscar_fragmentos(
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
    where query_embedding is not null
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
