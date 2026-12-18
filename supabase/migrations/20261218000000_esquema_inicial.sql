-- Esquema inicial de RutaAccesible (spec.md §5).
-- Tablas por fase: estacionamientos y reportes [F1]; documentos_rag y fragmentos_rag [F2];
-- bencineras y avisos [F3] se crean ahora, vacías.

-- Extensiones (en el esquema "extensions", convención de Supabase)
create extension if not exists postgis with schema extensions;
create extension if not exists vector with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Tipos
create type public.comuna as enum ('santiago', 'providencia', 'las_condes', 'nunoa');
create type public.estado_reporte as enum ('libre', 'ocupado', 'mal_uso', 'inexistente');
create type public.tipo_aviso as enum ('evento', 'corte', 'seguridad_comunal');

-- Estacionamientos reservados PcD
create table public.estacionamientos (
  id uuid primary key default gen_random_uuid(),
  osm_id text unique,
  comuna public.comuna not null,
  ubicacion extensions.geography(Point, 4326) not null,
  direccion text,
  capacidad int default 1,
  fuente text not null check (fuente in ('osm', 'municipal', 'propio')),
  verificado boolean default false,
  actualizado_en timestamptz default now()
);
create index estacionamientos_ubicacion_idx on public.estacionamientos using gist (ubicacion);

-- Reportes de estado (vigencia 45 min)
create table public.reportes (
  id uuid primary key default gen_random_uuid(),
  estacionamiento_id uuid references public.estacionamientos (id) on delete cascade,
  usuario_id uuid references auth.users (id) not null,
  estado public.estado_reporte not null,
  creado_en timestamptz default now(),
  expira_en timestamptz default now() + interval '45 minutes',
  idempotency_key text unique not null
);
create index reportes_vigentes_idx on public.reportes (estacionamiento_id, expira_en desc);

-- Bencineras (CNE) [F3]
create table public.bencineras (
  id uuid primary key default gen_random_uuid(),
  cne_id text unique,
  nombre text,
  marca text,
  comuna public.comuna,
  ubicacion extensions.geography(Point, 4326) not null,
  precios jsonb not null, -- {"93": 1290, "95": 1330, "97": 1380, "diesel": 1050}
  actualizado_en timestamptz not null
);
create index bencineras_ubicacion_idx on public.bencineras using gist (ubicacion);

-- Avisos (eventos, cortes, CEAD) [F3]
create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  tipo public.tipo_aviso not null,
  comuna public.comuna,
  zona extensions.geography(Polygon, 4326),
  titulo text not null,
  detalle text,
  fuente_url text not null,
  vigente_desde timestamptz not null,
  vigente_hasta timestamptz
);

-- RAG [F2]
create table public.documentos_rag (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  titulo text not null,
  fuente_url text not null,
  fecha_fuente date
);

create table public.fragmentos_rag (
  id uuid primary key default gen_random_uuid(),
  documento_id uuid references public.documentos_rag (id) on delete cascade,
  seccion text,
  contenido text not null,
  embedding extensions.vector(1024) not null,
  tsv tsvector generated always as (to_tsvector('spanish', contenido)) stored
);
create index fragmentos_rag_embedding_idx on public.fragmentos_rag
  using hnsw (embedding extensions.vector_cosine_ops);
create index fragmentos_rag_tsv_idx on public.fragmentos_rag using gin (tsv);
create index fragmentos_rag_documento_idx on public.fragmentos_rag (documento_id);

-- RLS activo en todas las tablas. La service_role (solo backend) lo omite.
alter table public.estacionamientos enable row level security;
alter table public.reportes enable row level security;
alter table public.bencineras enable row level security;
alter table public.avisos enable row level security;
alter table public.documentos_rag enable row level security;
alter table public.fragmentos_rag enable row level security;

-- Lectura pública del catálogo
create policy "lectura publica" on public.estacionamientos
  for select to anon, authenticated using (true);
create policy "lectura publica" on public.bencineras
  for select to anon, authenticated using (true);
create policy "lectura publica" on public.avisos
  for select to anon, authenticated using (true);
create policy "lectura publica" on public.documentos_rag
  for select to anon, authenticated using (true);

-- Reportes: cada usuario (anónimo incluido en el MVP) inserta solo a su nombre.
-- Sin política de select: la lectura agregada llega en F1 vía vista/RPC.
create policy "insertar reporte propio" on public.reportes
  for insert to authenticated with check ((select auth.uid()) = usuario_id);

-- fragmentos_rag: sin políticas → solo el backend con service_role.
