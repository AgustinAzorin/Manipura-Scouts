import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { faltantesAnexo, NOMBRE_CAMPO_ANEXO, type AnexoIndividualDTO, type AnexoIndividualResumenDTO } from '@scouttracker/shared';
import { sesionDe, type Dependencias } from '../app';
import { sinPermiso, validacion } from '../errores';
import { exigir } from '../servicios/acceso';
import { cargarActividad } from '../servicios/actividades';
import { columnasCambiadas, esquemaAnexo, validarCategoria, validarEdades } from '../servicios/anexos';
import {
  anexoIndividualVisible,
  listarAnexosIndividuales,
  serializarAnexoIndividual,
  veAnexosDelGrupo,
} from '../servicios/anexos-individuales';
import { cabeceraDeRama, usuariosDeRama } from '../servicios/fichas-actividad';
import { cargarRama } from '../servicios/fichas';
import { generarPdfAnexo } from '../servicios/pdf-ficha';
import { enlaceArchivo } from './archivos';

const pId = z.object({ id: z.string().uuid() });

/** Nombre del archivo del PDF, sin caracteres que confundan al celular. */
const nombrePdf = (titulo: string) => `Anexo - ${titulo.replace(/[\\/:*?"<>|\r\n]/g, ' ').trim() || 'sin título'}.pdf`.slice(0, 200);

/**
 * Anexos individuales: anexos sin Ficha de Actividad. Forman el banco de dinámicas del grupo y, si
 * tienen actividad, la describen sin armar la ficha entera. Se pueden asignar, completar, copiar a
 * una ficha y exportar en PDF.
 */
export async function rutasAnexosIndividuales(app: FastifyInstance, deps: Dependencias) {
  async function borrarArchivo(archivoId: string) {
    const a = await deps.db.deleteFrom('archivos').where('id', '=', archivoId).returning('clave').executeTakeFirst();
    if (a) await deps.almacenamiento.borrar(a.clave);
  }

  async function validarAsignado(grupoId: string, ramaId: string, usuarioId: string) {
    const usuarios = await usuariosDeRama(deps.db, grupoId, ramaId);
    if (!usuarios.some((u) => u.id === usuarioId)) throw validacion('El usuario no trabaja en esta rama', { asignadoA: 'Elegí un usuario de la rama' });
  }

  app.get('/grupos/:grupoId/anexos-individuales', async (req): Promise<AnexoIndividualResumenDTO[]> => {
    const s = sesionDe(req);
    const { grupoId } = z.object({ grupoId: z.string().uuid() }).parse(req.params);
    const { actividadId } = z.object({ actividadId: z.string().uuid().optional() }).parse(req.query);
    if (!veAnexosDelGrupo(s, grupoId)) throw sinPermiso('No tenés acceso a los anexos de este grupo');
    return listarAnexosIndividuales(deps.db, grupoId, actividadId);
  });

  // Con actividad, la rama es la de la actividad; si la actividad es de grupo, la que se indica.
  app.post('/anexos-individuales', async (req, reply): Promise<AnexoIndividualDTO> => {
    const s = sesionDe(req);
    const d = z
      .object({ ramaId: z.string().uuid().nullish(), actividadId: z.string().uuid().nullish(), asignadoA: z.string().uuid().nullish() })
      .parse(req.body ?? {});
    let grupoId: string;
    let ramaId: string;
    let equipoId: string | null = null;
    if (d.actividadId) {
      const a = await cargarActividad(deps.db, s, d.actividadId);
      const rama = a.rama_id ?? d.ramaId;
      if (!rama) throw validacion('Indicá la rama del anexo', { ramaId: 'Elegí la rama' });
      if (!a.rama_id && (await cargarRama(deps.db, rama)).grupo_id !== a.grupo_id) throw validacion('La rama no es de este grupo');
      grupoId = a.grupo_id;
      ramaId = rama;
      equipoId = a.equipo_id;
    } else {
      if (!d.ramaId) throw validacion('Indicá la rama del anexo', { ramaId: 'Elegí la rama' });
      const rama = await cargarRama(deps.db, d.ramaId);
      grupoId = rama.grupo_id;
      ramaId = rama.id;
    }
    exigir(s, 'fichaActividad', 'crear', { grupoId, ramaId, equipoId }, 'No tenés permiso para crear anexos en esta rama');
    if (d.asignadoA) await validarAsignado(grupoId, ramaId, d.asignadoA);
    const nuevo = await deps.db
      .insertInto('anexos_individuales')
      .values({
        grupo_id: grupoId,
        rama_id: ramaId,
        actividad_id: d.actividadId ?? null,
        creado_por: s.usuarioId,
        asignado_a: d.asignadoA ?? null,
        creado_en: deps.ahora(),
        actualizado_en: deps.ahora(),
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return reply.status(201).send(await serializarAnexoIndividual(deps.db, s, nuevo));
  });

  app.get('/anexos-individuales/:id', async (req): Promise<AnexoIndividualDTO> => {
    const s = sesionDe(req);
    const { id } = pId.parse(req.params);
    const { anexo } = await anexoIndividualVisible(deps.db, s, id);
    return serializarAnexoIndividual(deps.db, s, anexo);
  });

  app.patch('/anexos-individuales/:id', async (req): Promise<AnexoIndividualDTO> => {
    const s = sesionDe(req);
    const { id } = pId.parse(req.params);
    const { anexo, permisos } = await anexoIndividualVisible(deps.db, s, id);
    if (!permisos.editar) throw sinPermiso('Solo el autor, el educador asignado o quien puede editar Fichas de Actividad en la rama completa este anexo');
    const cuerpo = (req.body ?? {}) as Record<string, unknown>;
    const d = esquemaAnexo.parse(cuerpo);
    const { asignadoA } = z.object({ asignadoA: z.string().uuid().nullish() }).parse(cuerpo);
    if (asignadoA !== undefined) {
      if (!permisos.asignar) throw sinPermiso('Solo el autor o quien puede editar Fichas de Actividad en la rama elige quién completa el anexo');
      if (asignadoA) await validarAsignado(anexo.grupo_id, anexo.rama_id, asignadoA);
    }
    if (d.categoriaId) await validarCategoria(deps.db, anexo.rama_id, d.categoriaId);
    validarEdades(d, anexo);
    const nuevo = {
      titulo: d.titulo ?? anexo.titulo,
      categoriaId: d.categoriaId !== undefined ? d.categoriaId : anexo.categoria_id,
      desarrollo: d.desarrollo ?? anexo.desarrollo,
    };
    const fila = await deps.db
      .updateTable('anexos_individuales')
      .set({
        ...columnasCambiadas(d),
        ...(asignadoA !== undefined && { asignado_a: asignadoA ?? null }),
        // Si faltan obligatorios, deja de estar completo.
        ...(faltantesAnexo(nuevo).length > 0 && { completo: false }),
        actualizado_en: deps.ahora(),
      })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
    return serializarAnexoIndividual(deps.db, s, fila);
  });

  // Marcar como completo exige título, categoría y desarrollo, como en la ficha (RF-096).
  app.post('/anexos-individuales/:id/completo', async (req): Promise<AnexoIndividualDTO> => {
    const s = sesionDe(req);
    const { id } = pId.parse(req.params);
    const { anexo, permisos } = await anexoIndividualVisible(deps.db, s, id);
    if (!permisos.editar) throw sinPermiso('Solo el autor, el educador asignado o quien puede editar Fichas de Actividad en la rama completa este anexo');
    const { completo } = z.object({ completo: z.boolean() }).parse(req.body);
    if (completo) {
      const faltan = faltantesAnexo({ titulo: anexo.titulo, categoriaId: anexo.categoria_id, desarrollo: anexo.desarrollo });
      if (faltan.length) {
        throw validacion(
          `Faltan campos obligatorios: ${faltan.map((c) => NOMBRE_CAMPO_ANEXO[c]).join(', ')}`,
          Object.fromEntries(faltan.map((c) => [c, 'Obligatorio'])),
        );
      }
    }
    const fila = await deps.db
      .updateTable('anexos_individuales')
      .set({ completo, actualizado_en: deps.ahora() })
      .where('id', '=', id)
      .returningAll()
      .executeTakeFirstOrThrow();
    return serializarAnexoIndividual(deps.db, s, fila);
  });

  app.delete('/anexos-individuales/:id', async (req) => {
    const s = sesionDe(req);
    const { id } = pId.parse(req.params);
    const { anexo, permisos } = await anexoIndividualVisible(deps.db, s, id);
    if (!permisos.eliminar) throw sinPermiso('Solo el autor o quien puede eliminar Fichas de Actividad en la rama borra este anexo');
    await deps.db.deleteFrom('anexos_individuales').where('id', '=', id).execute();
    if (anexo.pdf_archivo_id) await borrarArchivo(anexo.pdf_archivo_id);
    return { ok: true };
  });

  // PDF propio: lo genera quien puede verlo, se guarda solo el último y se devuelve un enlace de
  // 10 minutos (RNF-022) para verlo o compartirlo. Si no está completo, sale como borrador.
  app.post('/anexos-individuales/:id/pdf', async (req): Promise<{ url: string; venceEn: string; nombre: string; borrador: boolean }> => {
    const s = sesionDe(req);
    const { id } = pId.parse(req.params);
    const { anexo } = await anexoIndividualVisible(deps.db, s, id);
    const dto = await serializarAnexoIndividual(deps.db, s, anexo);
    const cabecera = await cabeceraDeRama(deps.db, anexo.rama_id);
    let logo: { datos: Buffer; mime: string } | null = null;
    if (cabecera.logo) {
      const ar = await deps.db.selectFrom('archivos').select(['clave', 'mime']).where('id', '=', cabecera.logo).executeTakeFirst();
      if (ar) logo = { datos: await deps.almacenamiento.leer(ar.clave), mime: ar.mime };
    }
    const datos = await generarPdfAnexo(dto, {
      cabecera,
      categoria: dto.categorias.find((c) => c.id === dto.categoriaId)?.nombre ?? '',
      borrador: !anexo.completo,
      logo,
    });
    const nombre = nombrePdf(anexo.titulo);
    const clave = await deps.almacenamiento.guardar(datos);
    const archivo = await deps.db
      .insertInto('archivos')
      .values({ grupo_id: anexo.grupo_id, clave, nombre, mime: 'application/pdf', tamano: datos.length })
      .returning('id')
      .executeTakeFirstOrThrow();
    await deps.db.updateTable('anexos_individuales').set({ pdf_archivo_id: archivo.id }).where('id', '=', id).execute();
    if (anexo.pdf_archivo_id) await borrarArchivo(anexo.pdf_archivo_id);
    return { ...enlaceArchivo(deps, archivo.id), nombre, borrador: !anexo.completo };
  });
}
