import { normalizarTexto, type DatosAnexo } from '@scouttracker/shared';
import type { Selectable, Updateable } from 'kysely';
import { z } from 'zod';
import { json, type ColumnasContenidoAnexo, type Db } from '../db';
import { validacion } from '../errores';

/**
 * Campos de RD-005, comunes a los anexos de la Ficha de Actividad y a los anexos individuales.
 * Todos opcionales: el PATCH manda solo lo que cambia.
 */
const enteroOpcional = (max: number) => z.number().int().min(0).max(max).nullable();

export const esquemaAnexo = z
  .object({
    titulo: z.string().trim().max(300),
    categoriaId: z.string().uuid().nullable(),
    edadDesde: enteroOpcional(120),
    edadHasta: enteroOpcional(120),
    participantes: enteroOpcional(10_000),
    duracionMinutos: enteroOpcional(60 * 24 * 7),
    espacio: z.string().trim().max(300),
    educadores: z
      .string()
      .trim()
      .max(20)
      .refine((v) => v === '' || normalizarTexto(v) === 'todos' || /^\d{1,3}$/.test(v), 'Indicá un número o "todos"')
      .transform((v) => (normalizarTexto(v) === 'todos' ? 'todos' : v)),
    equipos: z.number().int().min(1).max(100).nullable(),
    motivacion: z.string().trim().max(2000),
    objetivos: z.string().trim().max(5000),
    areas: z.string().trim().max(2000),
    materiales: z
      .array(z.object({ cantidad: z.number().positive().max(100_000).nullable(), descripcion: z.string().trim().min(1, 'Falta la descripción').max(300), porEquipo: z.boolean() }))
      .max(100),
    desarrollo: z.string().max(30_000),
  })
  .partial()
  .refine((a) => a.edadDesde == null || a.edadHasta == null || a.edadDesde <= a.edadHasta, { message: 'La edad "desde" no puede ser mayor que "hasta"', path: ['edadHasta'] });

export type CambiosAnexo = z.infer<typeof esquemaAnexo>;
type FilaContenido = Selectable<ColumnasContenidoAnexo>;

/** La categoría tiene que ser del catálogo "Categoría de anexo" de la rama. */
export async function validarCategoria(db: Db, ramaId: string, categoriaId: string): Promise<void> {
  const c = await db
    .selectFrom('catalogo_valores')
    .select('id')
    .where('id', '=', categoriaId)
    .where('rama_id', '=', ramaId)
    .where('catalogo', '=', 'categoriaAnexo')
    .executeTakeFirst();
  if (!c) throw validacion('La categoría no es de esta rama', { categoriaId: 'Elegí una categoría' });
}

/** Valida las edades contra lo que ya tiene guardado el anexo. */
export function validarEdades(d: CambiosAnexo, actual: Pick<FilaContenido, 'edad_desde' | 'edad_hasta'>): void {
  if (d.edadDesde === undefined && d.edadHasta === undefined) return;
  const desde = d.edadDesde !== undefined ? d.edadDesde : actual.edad_desde;
  const hasta = d.edadHasta !== undefined ? d.edadHasta : actual.edad_hasta;
  if (desde != null && hasta != null && desde > hasta) throw validacion('La edad "desde" no puede ser mayor que "hasta"', { edadHasta: 'Tiene que ser mayor o igual' });
}

/** Columnas a actualizar con lo que vino en el PATCH. */
export function columnasCambiadas(d: CambiosAnexo): Updateable<ColumnasContenidoAnexo> {
  return {
    ...(d.titulo !== undefined && { titulo: d.titulo }),
    ...(d.categoriaId !== undefined && { categoria_id: d.categoriaId }),
    ...(d.edadDesde !== undefined && { edad_desde: d.edadDesde }),
    ...(d.edadHasta !== undefined && { edad_hasta: d.edadHasta }),
    ...(d.participantes !== undefined && { participantes: d.participantes }),
    ...(d.duracionMinutos !== undefined && { duracion_minutos: d.duracionMinutos }),
    ...(d.espacio !== undefined && { espacio: d.espacio }),
    ...(d.educadores !== undefined && { educadores: d.educadores }),
    ...(d.equipos !== undefined && { equipos: d.equipos }),
    ...(d.motivacion !== undefined && { motivacion: d.motivacion }),
    ...(d.objetivos !== undefined && { objetivos: d.objetivos }),
    ...(d.areas !== undefined && { areas: d.areas }),
    ...(d.materiales !== undefined && { materiales: json(d.materiales) }),
    ...(d.desarrollo !== undefined && { desarrollo: d.desarrollo }),
  };
}

/** Los campos de RD-005 de una fila, como los recibe la app. */
export function datosAnexo(a: FilaContenido): DatosAnexo {
  return {
    titulo: a.titulo,
    categoriaId: a.categoria_id,
    edadDesde: a.edad_desde,
    edadHasta: a.edad_hasta,
    participantes: a.participantes,
    duracionMinutos: a.duracion_minutos,
    espacio: a.espacio,
    educadores: a.educadores,
    equipos: a.equipos,
    motivacion: a.motivacion,
    objetivos: a.objetivos,
    areas: a.areas,
    materiales: a.materiales,
    desarrollo: a.desarrollo,
  };
}

/**
 * Contenido de un anexo para copiarlo a otra rama o a otro tipo de anexo. La categoría es un
 * catálogo de la rama: de otra rama se busca la del mismo nombre. La cantidad de equipos depende
 * de la rama: de otra rama se vuelve a la de la rama de destino.
 */
export async function contenidoParaCopiar(db: Db, origen: FilaContenido, ramaOrigen: string, ramaDestino: string) {
  let categoria = origen.categoria_id;
  if (categoria && ramaOrigen !== ramaDestino) {
    const nombre = await db.selectFrom('catalogo_valores').select('nombre').where('id', '=', categoria).executeTakeFirst();
    const propias = await db.selectFrom('catalogo_valores').select(['id', 'nombre']).where('rama_id', '=', ramaDestino).where('catalogo', '=', 'categoriaAnexo').where('activo', '=', true).execute();
    categoria = propias.find((c) => normalizarTexto(c.nombre) === normalizarTexto(nombre?.nombre))?.id ?? null;
  }
  return {
    titulo: origen.titulo,
    categoria_id: categoria,
    edad_desde: origen.edad_desde,
    edad_hasta: origen.edad_hasta,
    participantes: origen.participantes,
    duracion_minutos: origen.duracion_minutos,
    espacio: origen.espacio,
    educadores: origen.educadores,
    equipos: ramaOrigen === ramaDestino ? origen.equipos : null,
    motivacion: origen.motivacion,
    objetivos: origen.objetivos,
    areas: origen.areas,
    materiales: json(origen.materiales),
    desarrollo: origen.desarrollo,
  };
}
