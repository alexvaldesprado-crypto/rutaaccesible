import { z } from "zod";
import type { LlamarRest } from "../datos/supabase.js";
import { fragmentar, parsearFicha, type CabeceraFicha, type Fragmento } from "./fichas.js";
import { aVectorPg, type Embeber } from "./voyage.js";

/** Estado actual del índice en la base, por slug. */
export interface DocumentoIndexado {
  id: string;
  slug: string;
  fragmentos: Fragmento[];
}

export interface RepositorioRag {
  listar(): Promise<DocumentoIndexado[]>;
  guardarDocumento(cabecera: CabeceraFicha): Promise<string>;
  /** Inserta los fragmentos nuevos y después borra los anteriores del documento. */
  reemplazarFragmentos(
    documentoId: string,
    filas: (Fragmento & { embedding: number[] })[],
  ): Promise<void>;
  borrarDocumento(id: string): Promise<void>;
}

export interface ArchivoFicha {
  archivo: string;
  texto: string;
}

export interface ResumenIngesta {
  fichas: number;
  fragmentos: number;
  reindexadas: string[];
  sin_cambios: string[];
  borradas: string[];
  tokens_embeddings: number;
}

/** Clave comparable de un conjunto de fragmentos (el orden en la base no importa). */
function huella(fragmentos: Fragmento[]): string {
  return fragmentos
    .map((f) => `${f.seccion}\u0000${f.contenido}`)
    .sort()
    .join("\u0001");
}

/**
 * Indexa las fichas de forma idempotente (spec.md §8):
 * - valida todas antes de escribir nada (una ficha inválida detiene la ingesta);
 * - solo pide embeddings de las fichas cuyo contenido cambió (o todas con `forzar`);
 * - borra del índice las fichas que ya no están en rag/documentos.
 */
export async function ingerir(
  archivos: ArchivoFicha[],
  deps: { repo: RepositorioRag; embeber: Embeber; forzar?: boolean; soloValidar?: boolean },
): Promise<ResumenIngesta> {
  const fichas = archivos.map((a) => parsearFicha(a.archivo, a.texto));
  const repetido = fichas.find(
    (f, i) => fichas.findIndex((g) => g.cabecera.slug === f.cabecera.slug) !== i,
  );
  if (repetido) throw new Error(`slug repetido: ${repetido.cabecera.slug}`);

  const resumen: ResumenIngesta = {
    fichas: fichas.length,
    fragmentos: 0,
    reindexadas: [],
    sin_cambios: [],
    borradas: [],
    tokens_embeddings: 0,
  };
  const planes = fichas.map((f) => ({ ficha: f, fragmentos: fragmentar(f) }));
  resumen.fragmentos = planes.reduce((n, p) => n + p.fragmentos.length, 0);
  if (deps.soloValidar) return resumen;

  const actuales = new Map((await deps.repo.listar()).map((d) => [d.slug, d]));
  const cambiadas: { id: string; slug: string; fragmentos: Fragmento[] }[] = [];
  for (const { ficha, fragmentos } of planes) {
    const slug = ficha.cabecera.slug;
    const previo = actuales.get(slug);
    const id = await deps.repo.guardarDocumento(ficha.cabecera);
    if (!deps.forzar && previo && huella(previo.fragmentos) === huella(fragmentos)) {
      resumen.sin_cambios.push(slug);
    } else {
      cambiadas.push({ id, slug, fragmentos });
    }
  }

  // Una sola llamada de embeddings para todo lo que cambió: el cliente la parte en pocos lotes.
  const textos = cambiadas.flatMap((c) => c.fragmentos.map((f) => f.contenido));
  if (textos.length > 0) {
    const { vectores, tokens } = await deps.embeber(textos, "document");
    resumen.tokens_embeddings = tokens;
    let i = 0;
    for (const c of cambiadas) {
      const filas = c.fragmentos.map((f) => ({ ...f, embedding: vectores[i++] ?? [] }));
      await deps.repo.reemplazarFragmentos(c.id, filas);
      resumen.reindexadas.push(c.slug);
    }
  }

  const vigentes = new Set(fichas.map((f) => f.cabecera.slug));
  for (const doc of actuales.values()) {
    if (!vigentes.has(doc.slug)) {
      await deps.repo.borrarDocumento(doc.id);
      resumen.borradas.push(doc.slug);
    }
  }
  return resumen;
}

const filaDocumento = z.object({ id: z.guid(), slug: z.string() });
const filaFragmento = z.object({
  id: z.guid(),
  documento_id: z.guid(),
  seccion: z.string().nullable(),
  contenido: z.string(),
});

function exigir(status: number, esperado: number[], accion: string) {
  if (!esperado.includes(status)) throw new Error(`Supabase ${accion}: HTTP ${status}`);
}

/** Repositorio sobre la PostgREST de Supabase con la service_role (solo backend). */
export function repositorioRagSupabase(rest: LlamarRest): RepositorioRag {
  return {
    async listar() {
      const docs = await rest("GET", "documentos_rag?select=id,slug");
      exigir(docs.status, [200], "listar documentos");
      const frags = await rest("GET", "fragmentos_rag?select=id,documento_id,seccion,contenido");
      exigir(frags.status, [200], "listar fragmentos");
      const porDoc = new Map<string, Fragmento[]>();
      for (const f of z.array(filaFragmento).parse(frags.cuerpo)) {
        const lista = porDoc.get(f.documento_id) ?? [];
        lista.push({ seccion: f.seccion ?? "", contenido: f.contenido });
        porDoc.set(f.documento_id, lista);
      }
      return z
        .array(filaDocumento)
        .parse(docs.cuerpo)
        .map((d) => ({ ...d, fragmentos: porDoc.get(d.id) ?? [] }));
    },

    async guardarDocumento(c) {
      const r = await rest("POST", "documentos_rag?on_conflict=slug&select=id,slug", {
        cuerpo: [
          {
            slug: c.slug,
            titulo: c.titulo,
            fuente_url: c.fuente_url,
            fecha_fuente: c.fecha_fuente,
          },
        ],
        prefer: "resolution=merge-duplicates,return=representation",
      });
      exigir(r.status, [200, 201], "guardar documento");
      const [fila] = z.array(filaDocumento).min(1).parse(r.cuerpo);
      if (!fila) throw new Error("Supabase guardar documento: sin fila");
      return fila.id;
    },

    async reemplazarFragmentos(documentoId, filas) {
      const r = await rest("POST", "fragmentos_rag?select=id", {
        cuerpo: filas.map((f) => ({
          documento_id: documentoId,
          seccion: f.seccion,
          contenido: f.contenido,
          embedding: aVectorPg(f.embedding),
        })),
        prefer: "return=representation",
      });
      exigir(r.status, [201], "insertar fragmentos");
      const nuevos = z.array(z.object({ id: z.guid() })).parse(r.cuerpo);
      const excluir = nuevos.map((n) => n.id).join(",");
      const filtro = excluir ? `&id=not.in.(${excluir})` : "";
      const b = await rest("DELETE", `fragmentos_rag?documento_id=eq.${documentoId}${filtro}`);
      exigir(b.status, [200, 204], "borrar fragmentos anteriores");
    },

    async borrarDocumento(id) {
      const r = await rest("DELETE", `documentos_rag?id=eq.${id}`);
      exigir(r.status, [200, 204], "borrar documento");
    },
  };
}
