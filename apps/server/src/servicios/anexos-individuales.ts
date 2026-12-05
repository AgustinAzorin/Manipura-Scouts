import { CODIGOS_ERROR, puede, tienePermiso, type AnexoIndividualDTO, type AnexoIndividualResumenDTO, type UsuarioRamaDTO } from '@scouttracker/shared';
import type { Db, FilaAnexoIndividual } from '../db';
import { ErrorHttp, noEncontrado, sinPermiso } from '../errores';
import type { Sesion } from './acceso';
import { datosAnexo } from './anexos';
import { equiposActivos, usuariosDeRama } from './fichas-actividad';

/**
 * Los anexos individuales son del grupo: los ve cualquiera que vea Fichas de Actividad en alguna
 * rama o equipo del grupo, además de su autor y del educador asignado.
 */
export const veAnexosDelGrupo = (s: Sesion, grupoId: string) =>
  s.asignaciones.some((a) => a.grupoId === grupoId && tienePermiso(a.rol.permisos, 'fichaActividad', 'ver'));

export interface PermisosAnexoIndividual {
  ver: boolean;
  /** Completar el contenido y marcarlo completo. */
  editar: boolean;
  /** Elegir quién lo completa. */
  asignar: boolean;
  eliminar: boolean;
}

/**
 * Ver: el grupo. Editar: autor, asignado o quien edita fichas en la rama. Asignar: autor o quien
 * edita fichas en la rama. Eliminar: autor o quien elimina fichas en la rama.
 */
export function permisosAnexoIndividual(s: Sesion, a: Pick<FilaAnexoIndividual, 'grupo_id' | 'rama_id' | 'creado_por' | 'asignado_a'>): PermisosAnexoIndividual {
  const o = { grupoId: a.grupo_id, ramaId: a.rama_id };
  const esAutor = !!a.creado_por && a.creado_por === s.usuarioId;
  const esAsignado = !!a.asignado_a && a.asignado_a === s.usuarioId;
  const editaRama = puede(s.asignaciones, 'fichaActividad', 'editar', o);
  return {
    ver: esAutor || esAsignado || veAnexosDelGrupo(s, a.grupo_id),
    editar: esAutor || esAsignado || editaRama,
    asignar: esAutor || editaRama,
    eliminar: esAutor || puede(s.asignaciones, 'fichaActividad', 'eliminar', o),
  };
}

export async function cargarAnexoIndividual(db: Db, id: string): Promise<FilaAnexoIndividual> {
  const a = await db
    .selectFrom('anexos_individuales as x')
    .innerJoin('grupos as g', 'g.id', 'x.grupo_id')
    .selectAll('x')
    .select('g.activo as grupo_activo')
    .where('x.id', '=', id)
    .executeTakeFirst();
  if (!a) throw noEncontrado('El anexo no existe');
  if (!a.grupo_activo) throw new ErrorHttp(403, CODIGOS_ERROR.grupoDesactivado, 'El grupo está desactivado');
  const { grupo_activo: _, ...fila } = a;
  return fila;
}

/** Carga el anexo y exige poder verlo. */
export async function anexoIndividualVisible(db: Db, s: Sesion, id: string): Promise<{ anexo: FilaAnexoIndividual; permisos: PermisosAnexoIndividual }> {
  const anexo = await cargarAnexoIndividual(db, id);
  const permisos = permisosAnexoIndividual(s, anexo);
  if (!permisos.ver) throw sinPermiso('No tenés acceso a este anexo');
  return { anexo, permisos };
}

/** Usuarios por id, con nombre aunque ya no trabajen en la rama. */
async function nombresDe(db: Db, ids: (string | null)[], conocidos: UsuarioRamaDTO[]): Promise<Map<string, UsuarioRamaDTO>> {
  const mapa = new Map(conocidos.map((u) => [u.id, u]));
  const faltan = [...new Set(ids.filter((id): id is string => !!id && !mapa.has(id)))];
  if (faltan.length) {
    for (const u of await db.selectFrom('usuarios').select(['id', 'nombre']).where('id', 'in', faltan).execute()) mapa.set(u.id, u);
  }
  return mapa;
}

async function actividadDe(db: Db, actividadId: string | null) {
  if (!actividadId) return null;
  const a = await db.selectFrom('actividades').select(['id', 'nombre', 'inicio', 'fin']).where('id', '=', actividadId).executeTakeFirst();
  return a ? { id: a.id, nombre: a.nombre, inicio: a.inicio.toISOString(), fin: a.fin.toISOString() } : null;
}

export async function serializarAnexoIndividual(db: Db, s: Sesion, a: FilaAnexoIndividual): Promise<AnexoIndividualDTO> {
  const [rama, usuarios, categorias, equipos, actividad] = await Promise.all([
    db.selectFrom('ramas').select('nombre').where('id', '=', a.rama_id).executeTakeFirstOrThrow(),
    usuariosDeRama(db, a.grupo_id, a.rama_id),
    db
      .selectFrom('catalogo_valores')
      .select(['id', 'nombre', 'activo'])
      .where('rama_id', '=', a.rama_id)
      .where('catalogo', '=', 'categoriaAnexo')
      .orderBy('orden')
      .orderBy('nombre')
      .execute(),
    equiposActivos(db, a.rama_id),
    actividadDe(db, a.actividad_id),
  ]);
  const nombres = await nombresDe(db, [a.creado_por, a.asignado_a], usuarios);
  const { ver: _, ...permisos } = permisosAnexoIndividual(s, a);
  return {
    id: a.id,
    grupoId: a.grupo_id,
    ramaId: a.rama_id,
    ramaNombre: rama.nombre,
    actividad,
    creadoPor: a.creado_por ? (nombres.get(a.creado_por) ?? null) : null,
    asignadoA: a.asignado_a ? (nombres.get(a.asignado_a) ?? { id: a.asignado_a, nombre: 'Usuario sin acceso' }) : null,
    completo: a.completo,
    actualizadoEn: a.actualizado_en.toISOString(),
    ...datosAnexo(a),
    categorias,
    usuariosRama: usuarios,
    equiposActivos: equipos,
    permisos,
  };
}

/** El banco del grupo, opcionalmente solo los de una actividad. */
export async function listarAnexosIndividuales(db: Db, grupoId: string, actividadId?: string): Promise<AnexoIndividualResumenDTO[]> {
  let q = db
    .selectFrom('anexos_individuales as x')
    .innerJoin('ramas as r', 'r.id', 'x.rama_id')
    .leftJoin('actividades as a', 'a.id', 'x.actividad_id')
    .leftJoin('catalogo_valores as c', 'c.id', 'x.categoria_id')
    .leftJoin('usuarios as u', 'u.id', 'x.asignado_a')
    .select([
      'x.id',
      'x.titulo',
      'x.rama_id',
      'x.completo',
      'x.actualizado_en',
      'x.asignado_a',
      'r.nombre as rama',
      'c.nombre as categoria',
      'a.id as actividad_id',
      'a.nombre as actividad',
      'a.inicio',
      'a.fin',
      'u.nombre as asignado',
    ])
    .where('x.grupo_id', '=', grupoId);
  if (actividadId) q = q.where('x.actividad_id', '=', actividadId);
  const filas = await q.orderBy('x.actualizado_en', 'desc').limit(1000).execute();
  return filas.map((x) => ({
    id: x.id,
    titulo: x.titulo,
    categoria: x.categoria,
    ramaId: x.rama_id,
    ramaNombre: x.rama,
    actividad: x.actividad_id && x.actividad && x.inicio && x.fin ? { id: x.actividad_id, nombre: x.actividad, inicio: x.inicio.toISOString(), fin: x.fin.toISOString() } : null,
    asignadoA: x.asignado_a ? { id: x.asignado_a, nombre: x.asignado ?? 'Usuario sin acceso' } : null,
    completo: x.completo,
    actualizadoEn: x.actualizado_en.toISOString(),
  }));
}
