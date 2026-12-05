import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type {
  AnexoIndividualDTO,
  AnexoIndividualResumenDTO,
  AnexoPendienteDTO,
  AnexoReutilizableDTO,
  FichaActividadDTO,
  TipoActividadDTO,
} from '@scouttracker/shared';
import type { Content } from 'pdfmake/interfaces';
import { definicionPdfAnexo } from '../src/servicios/pdf-ficha';
import { activar, crearEntorno, escenarioBase, usuarioCon, type Cliente, type Entorno, type Escenario } from './ayudas';

let e: Entorno;
let esc: Escenario;
let tipos: Record<string, string>;
let categoria: string;
beforeEach(async () => {
  e = await crearEntorno();
  esc = await escenarioBase(e);
  const lista: TipoActividadDTO[] = (await esc.admin.get(`/grupos/${esc.grupoId}/tipos-actividad`)).json();
  tipos = Object.fromEntries(lista.map((t) => [t.nombre, t.id]));
  categoria = (await esc.admin.post(`/ramas/${esc.caminantes}/catalogos`, { catalogo: 'categoriaAnexo', nombre: 'Juego activo' })).json().id;
});
afterEach(async () => {
  await e.cerrar();
});

const ok = async <T>(r: Promise<{ statusCode: number; body: string; json(): unknown }>, estado = 200): Promise<T> => {
  const res = await r;
  if (res.statusCode !== estado) throw new Error(`${res.statusCode}: ${res.body}`);
  return res.json() as T;
};

const idDe = async (cliente: Cliente) => (await ok<{ usuario: { id: string } }>(cliente.get('/yo'))).usuario.id;

const crearAnexo = (cuerpo: Record<string, unknown> = {}, cliente: Cliente = esc.admin) =>
  ok<AnexoIndividualDTO>(cliente.post('/anexos-individuales', { ramaId: esc.caminantes, ...cuerpo }), 201);

const completar = async (id: string, datos: Record<string, unknown> = {}, cliente: Cliente = esc.admin) => {
  await ok(cliente.patch(`/anexos-individuales/${id}`, { titulo: 'La telaraña', categoriaId: categoria, desarrollo: 'Se juega en ronda.', ...datos }));
  return ok<AnexoIndividualDTO>(cliente.post(`/anexos-individuales/${id}/completo`, { completo: true }));
};

const crearActividad = (extra: Record<string, unknown> = {}) =>
  ok<{ id: string }>(
    esc.admin.post('/actividades', {
      grupoId: esc.grupoId,
      tipoId: tipos['Reunión de sábado'],
      nombre: 'Reunión del sábado',
      inicio: '2026-03-14T17:00:00Z',
      fin: '2026-03-14T21:00:00Z',
      alcance: 'rama',
      ramaId: esc.caminantes,
      ...extra,
    }),
    201,
  );

function textoDe(c: unknown): string[] {
  if (typeof c === 'string') return [c];
  if (Array.isArray(c)) return c.flatMap(textoDe);
  if (c && typeof c === 'object') {
    const o = c as Record<string, unknown>;
    return [o.text, o.stack, o.ul, o.ol, (o.table as { body?: unknown } | undefined)?.body].flatMap((x) => (x === undefined ? [] : textoDe(x)));
  }
  return [];
}

describe('banco de anexos del grupo', () => {
  it('lo crea un educador sin actividad; lo ve un usuario de otra rama del grupo pero no uno de otro grupo', async () => {
    const edu = await usuarioCon(e, esc, 'edu@scout.test', 'Educador', { alcance: 'rama', ramaId: esc.caminantes });
    const deUnidad = await usuarioCon(e, esc, 'unidad@scout.test', 'Solo lectura', { alcance: 'rama', ramaId: esc.unidad });
    const a = await crearAnexo({}, edu);
    expect(a).toMatchObject({ ramaId: esc.caminantes, ramaNombre: 'Caminantes', actividad: null, completo: false, permisos: { editar: true, asignar: true, eliminar: true } });
    expect(a.creadoPor?.id).toBe(await idDe(edu));
    expect(a.categorias.map((c) => c.nombre)).toEqual(['Juego activo']);
    expect(a.equiposActivos).toBe(4);

    const banco = await ok<AnexoIndividualResumenDTO[]>(deUnidad.get(`/grupos/${esc.grupoId}/anexos-individuales`));
    expect(banco.map((x) => x.id)).toEqual([a.id]);
    const visto = await ok<AnexoIndividualDTO>(deUnidad.get(`/anexos-individuales/${a.id}`));
    expect(visto.permisos).toEqual({ editar: false, asignar: false, eliminar: false });
    expect((await deUnidad.patch(`/anexos-individuales/${a.id}`, { titulo: 'X' })).statusCode).toBe(403);
    expect((await deUnidad.delete(`/anexos-individuales/${a.id}`)).statusCode).toBe(403);

    const grupoB = (await esc.plataforma.post('/plataforma/grupos', { nombre: 'Grupo B' })).json().id;
    await esc.plataforma.post(`/plataforma/grupos/${grupoB}/admins`, { nombre: 'Intruso', email: 'intruso@b.test' });
    const intruso = await activar(e, 'intruso@b.test');
    expect((await intruso.get(`/grupos/${esc.grupoId}/anexos-individuales`)).statusCode).toBe(403);
    expect((await intruso.get(`/anexos-individuales/${a.id}`)).statusCode).toBe(403);
    expect((await intruso.post(`/anexos-individuales/${a.id}/pdf`, {})).statusCode).toBe(403);
    expect((await intruso.post('/anexos-individuales', { ramaId: esc.caminantes })).statusCode).toBe(403);
  });

  it('sin permiso de crear en la rama no se crea', async () => {
    const lector = await usuarioCon(e, esc, 'lector@scout.test', 'Solo lectura', { alcance: 'rama', ramaId: esc.caminantes });
    expect((await lector.post('/anexos-individuales', { ramaId: esc.caminantes })).statusCode).toBe(403);
    expect((await esc.admin.post('/anexos-individuales', {})).statusCode).toBe(400);
  });

  it('el asignado lo ve en sus pendientes y lo completa; "completo" exige título, categoría y desarrollo', async () => {
    const lector = await usuarioCon(e, esc, 'lector@scout.test', 'Solo lectura', { alcance: 'rama', ramaId: esc.caminantes });
    const a = await crearAnexo({ asignadoA: await idDe(lector) });
    const pendientes = await ok<AnexoPendienteDTO[]>(lector.get('/yo/anexos-pendientes'));
    expect(pendientes).toEqual([expect.objectContaining({ tipo: 'individual', id: a.id, actividadNombre: null, inicio: null })]);

    const comoAsignado = await ok<AnexoIndividualDTO>(lector.get(`/anexos-individuales/${a.id}`));
    expect(comoAsignado.permisos).toEqual({ editar: true, asignar: false, eliminar: false });
    expect((await lector.patch(`/anexos-individuales/${a.id}`, { asignadoA: null })).statusCode).toBe(403);
    await ok(lector.patch(`/anexos-individuales/${a.id}`, { titulo: 'Observa tu alrededor' }));
    const r = await lector.post(`/anexos-individuales/${a.id}/completo`, { completo: true });
    expect(r.statusCode).toBe(400);
    expect(Object.keys(r.json().campos)).toEqual(['categoriaId', 'desarrollo']);

    await completar(a.id, {}, lector);
    expect(await ok<AnexoPendienteDTO[]>(lector.get('/yo/anexos-pendientes'))).toEqual([]);
    const vacio = await ok<AnexoIndividualDTO>(lector.patch(`/anexos-individuales/${a.id}`, { desarrollo: ' ' }));
    expect(vacio.completo).toBe(false);

    // Solo se asigna a usuarios de la rama, y la categoría tiene que ser de la rama.
    const deUnidad = await usuarioCon(e, esc, 'unidad@scout.test', 'Educador', { alcance: 'rama', ramaId: esc.unidad });
    expect((await esc.admin.patch(`/anexos-individuales/${a.id}`, { asignadoA: await idDe(deUnidad) })).statusCode).toBe(400);
    const deOtraRama = (await esc.admin.post(`/ramas/${esc.unidad}/catalogos`, { catalogo: 'categoriaAnexo', nombre: 'Taller' })).json().id;
    expect((await esc.admin.patch(`/anexos-individuales/${a.id}`, { categoriaId: deOtraRama })).statusCode).toBe(400);
  });
});

describe('anexo de una actividad sin ficha', () => {
  it('toma la rama de la actividad, se lista por actividad y deja de estar pendiente si la actividad se cancela', async () => {
    const edu = await usuarioCon(e, esc, 'edu@scout.test', 'Educador', { alcance: 'rama', ramaId: esc.caminantes });
    const act = await crearActividad();
    const a = await crearAnexo({ ramaId: null, actividadId: act.id, asignadoA: await idDe(edu) });
    expect(a.ramaId).toBe(esc.caminantes);
    expect(a.actividad).toMatchObject({ id: act.id, nombre: 'Reunión del sábado' });
    await crearAnexo();

    const deLaActividad = await ok<AnexoIndividualResumenDTO[]>(esc.admin.get(`/grupos/${esc.grupoId}/anexos-individuales?actividadId=${act.id}`));
    expect(deLaActividad.map((x) => x.id)).toEqual([a.id]);
    expect(await ok<AnexoPendienteDTO[]>(edu.get('/yo/anexos-pendientes'))).toEqual([
      expect.objectContaining({ tipo: 'individual', id: a.id, actividadNombre: 'Reunión del sábado', inicio: '2026-03-14T17:00:00.000Z' }),
    ]);

    await ok(esc.admin.post(`/actividades/${act.id}/cancelar`, {}));
    expect(await ok<AnexoPendienteDTO[]>(edu.get('/yo/anexos-pendientes'))).toEqual([]);
  });

  it('una actividad de grupo pide la rama; una actividad que el usuario no ve se rechaza', async () => {
    const deGrupo = await crearActividad({ alcance: 'grupo', ramaId: null });
    expect((await esc.admin.post('/anexos-individuales', { actividadId: deGrupo.id })).statusCode).toBe(400);
    const a = await crearAnexo({ actividadId: deGrupo.id, ramaId: esc.unidad });
    expect(a.ramaId).toBe(esc.unidad);

    const deUnidad = await usuarioCon(e, esc, 'unidad@scout.test', 'Educador', { alcance: 'rama', ramaId: esc.unidad });
    const deCaminantes = await crearActividad();
    expect((await deUnidad.post('/anexos-individuales', { actividadId: deCaminantes.id, ramaId: esc.unidad })).statusCode).toBe(403);
  });
});

describe('PDF del anexo individual', () => {
  it('incompleto sale como borrador; completo, con la tabla, los materiales totales y el enlace temporal', async () => {
    const a = await crearAnexo({ actividadId: (await crearActividad()).id });
    const borrador = await ok<{ url: string; nombre: string; borrador: boolean }>(esc.admin.post(`/anexos-individuales/${a.id}/pdf`, {}));
    expect(borrador.borrador).toBe(true);
    expect(borrador.url).toMatch(/^https:\/\/scout\.test\/archivos\/.+\?vence=\d+&firma=/);

    await completar(a.id, {
      titulo: 'La telaraña del reencuentro',
      equipos: null,
      materiales: [
        { cantidad: 2, descripcion: 'ovillos de lana', porEquipo: true },
        { cantidad: 1, descripcion: 'silbato', porEquipo: false },
      ],
    });
    const final = await ok<{ url: string; nombre: string; borrador: boolean }>(esc.admin.post(`/anexos-individuales/${a.id}/pdf`, {}));
    expect(final).toMatchObject({ borrador: false, nombre: 'Anexo - La telaraña del reencuentro.pdf' });
    // Se guarda solo el último PDF.
    const archivos = await e.db.selectFrom('archivos').select('id').where('mime', '=', 'application/pdf').execute();
    expect(archivos).toHaveLength(1);
    const descarga = await e.app.inject({ method: 'GET', url: final.url.replace('https://scout.test', '') });
    expect(descarga.statusCode).toBe(200);
    expect(descarga.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    const dto = await ok<AnexoIndividualDTO>(esc.admin.get(`/anexos-individuales/${a.id}`));
    const def = definicionPdfAnexo(dto, { cabecera: { nombreGrupo: 'Grupo Scout General Paz', nombreComunidad: 'Posta Antártida Argentina' }, categoria: 'Juego activo', borrador: false, logo: null });
    const texto = textoDe(def.content as Content).join('');
    expect(texto).toContain('ANEXO   La telaraña del reencuentro');
    expect(texto).toContain('Reunión del sábado');
    expect(texto).toContain('Materiales totales');
    // 2 ovillos por equipo × 4 equipos activos.
    expect(texto).toContain('8ovillos de lana');
    expect(def.watermark).toBeUndefined();

    // Borrarlo borra también su PDF.
    await ok(esc.admin.delete(`/anexos-individuales/${a.id}`));
    expect(await e.db.selectFrom('archivos').select('id').where('mime', '=', 'application/pdf').execute()).toHaveLength(0);
  });
});

describe('copiar un anexo del banco a una Ficha de Actividad', () => {
  it('lo ofrece entre los reutilizables y la copia es independiente', async () => {
    const original = await crearAnexo();
    await completar(original.id, { titulo: 'Observa tu alrededor', duracionMinutos: 30 });
    const ficha = await ok<FichaActividadDTO>(esc.admin.post(`/actividades/${(await crearActividad()).id}/ficha-actividad`, {}), 201);

    const disponibles = await ok<AnexoReutilizableDTO[]>(esc.admin.get(`/fichas-actividad/${ficha.id}/anexos-reutilizables`));
    expect(disponibles).toEqual([expect.objectContaining({ origen: 'individual', id: original.id, numero: null, titulo: 'Observa tu alrededor', actividadNombre: null })]);

    const r = await ok<FichaActividadDTO>(esc.admin.post(`/fichas-actividad/${ficha.id}/anexos/copiar`, { anexoIndividualId: original.id }), 201);
    expect(r.anexos[0]).toMatchObject({ numero: 1, titulo: 'Observa tu alrededor', duracionMinutos: 30, categoriaId: categoria, completo: true });
    await ok(esc.admin.patch(`/anexos/${r.anexos[0]!.id}`, { duracionMinutos: 45 }));
    expect((await ok<AnexoIndividualDTO>(esc.admin.get(`/anexos-individuales/${original.id}`))).duracionMinutos).toBe(30);
  });
});
