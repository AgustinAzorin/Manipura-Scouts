import { readFileSync } from 'node:fs';
import { Kysely, PostgresDialect, type ColumnType, type Generated, type Selectable } from 'kysely';
import pg from 'pg';
import type { Antelacion, AreaFicha, Destino, EducadorCabecera, EstadoFichaActividad, FilaGrilla, MaterialAnexo } from '@scouttracker/shared';

// Las columnas `date` se leen como texto "AAAA-MM-DD" para no mezclar zonas horarias.
pg.types.setTypeParser(1082, (v: string) => v);
// bigint (bigserial) como número: los ids de historial y auditoría no superan 2^53.
pg.types.setTypeParser(20, (v: string) => Number(v));

type Creado = ColumnType<Date, Date | string | undefined, Date | string>;
type Instante = ColumnType<Date, Date | string, Date | string>;
type JsonCol<T> = ColumnType<T, string, string>;

export interface TablaGrupos {
  id: Generated<string>;
  nombre: string;
  activo: Generated<boolean>;
  creado_en: Creado;
}

export interface TablaRamas {
  id: Generated<string>;
  grupo_id: string;
  nombre: string;
  comunidad: string | null;
  campos_ocultos: ColumnType<string[], string[] | undefined, string[]>;
  creado_en: Creado;
}

export interface TablaArchivos {
  id: Generated<string>;
  grupo_id: string;
  clave: string;
  nombre: string;
  mime: string;
  tamano: number;
  creado_en: Creado;
}

export interface TablaEquipos {
  id: Generated<string>;
  grupo_id: string;
  rama_id: string;
  nombre: string;
  activo: Generated<boolean>;
  desactivado_en: Instante | null;
  logo_archivo_id: string | null;
  creado_en: Creado;
}

export interface TablaUsuarios {
  id: Generated<string>;
  nombre: string;
  email: string;
  password_hash: string | null;
  es_admin_plataforma: Generated<boolean>;
  intentos_fallidos: Generated<number>;
  bloqueado_hasta: Instante | null;
  creado_en: Creado;
}

export interface TablaMiembros {
  usuario_id: string;
  grupo_id: string;
  activo: Generated<boolean>;
  creado_en: Creado;
}

export interface TablaEnlaces {
  id: Generated<string>;
  usuario_id: string;
  tipo: 'invitacion' | 'recuperacion';
  token_hash: string;
  vence_en: Instante;
  usado_en: Instante | null;
  creado_en: Creado;
}

export interface TablaSesiones {
  id: Generated<string>;
  usuario_id: string;
  token_hash: string;
  creado_en: Creado;
  vence_en: Instante;
}

export interface TablaRoles {
  id: Generated<string>;
  grupo_id: string;
  nombre: string;
  permisos: JsonCol<Record<string, string[]>>;
  ver_sensibles: Generated<boolean>;
  sistema: string | null;
  creado_en: Creado;
}

export interface TablaAsignaciones {
  id: Generated<string>;
  usuario_id: string;
  grupo_id: string;
  rol_id: string;
  alcance: 'grupo' | 'rama' | 'equipo';
  rama_id: string | null;
  equipo_id: string | null;
  creado_en: Creado;
}

export interface TablaCatalogoValores {
  id: Generated<string>;
  grupo_id: string;
  rama_id: string;
  catalogo: string;
  nombre: string;
  activo: Generated<boolean>;
  orden: Generated<number>;
  logo_archivo_id: string | null;
  es_adulto: Generated<boolean>;
  creado_en: Creado;
}

export interface TablaCamposPropios {
  id: Generated<string>;
  grupo_id: string;
  rama_id: string;
  nombre: string;
  tipo: 'texto' | 'booleano' | 'fecha' | 'lista';
  seccion: string;
  sensible: Generated<boolean>;
  opciones: ColumnType<string[], string[] | undefined, string[]>;
  activo: Generated<boolean>;
  orden: Generated<number>;
  creado_en: Creado;
}

export interface TablaFichas {
  id: Generated<string>;
  grupo_id: string;
  rama_id: string;
  equipo_id: string | null;
  estado: 'activa' | 'incompleta' | 'archivada' | 'anonimizada';
  incompleta_motivos: ColumnType<string[], string[] | undefined, string[]>;
  apellido: string | null;
  nombre: string | null;
  dni: string | null;
  fecha_nacimiento: string | null;
  religion_id: string | null;
  categoria_miembro_id: string | null;
  tel_emergencia_1: string | null;
  tel_emergencia_2: string | null;
  tel_propio: string | null;
  promesa_id: string | null;
  etapa_id: string | null;
  elemento_id: string | null;
  raid_id: string | null;
  cordi: 'coordinador' | 'subcoordinador' | null;
  guardian_id: string | null;
  rol_comunidad: string | null;
  tiene_tada: Generated<boolean>;
  mistica: string | null;
  ingreso_movimiento_id: string | null;
  fecha_revision_diario: string | null;
  cuotas: ColumnType<Record<string, string | null>, string | undefined, string>;
  campos_propios: ColumnType<Record<string, unknown>, string | undefined, string>;
  anio_nacimiento: number | null;
  estado_tada_final: string | null;
  version: Generated<number>;
  archivada_en: Instante | null;
  anonimizada_en: Instante | null;
  creado_en: Creado;
  actualizado_en: Creado;
}

export interface TablaDocumentos {
  id: Generated<string>;
  grupo_id: string;
  ficha_id: string;
  tipo: string;
  estado: string;
  fecha_entrega: string | null;
  archivo_id: string | null;
  actualizado_en: Creado;
}

export interface TablaHistorial {
  id: Generated<number>;
  grupo_id: string;
  ficha_id: string;
  usuario_id: string | null;
  campo: string;
  valor_anterior: string | null;
  valor_nuevo: string | null;
  version: number;
  creado_en: Creado;
}

export interface TablaAuditoria {
  id: Generated<number>;
  grupo_id: string | null;
  usuario_id: string | null;
  accion: string;
  ficha_id: string | null;
  detalle: ColumnType<Record<string, unknown>, string | undefined, string>;
  creado_en: Creado;
}

export interface TablaMails {
  id: Generated<number>;
  tipo: string;
  enviado: boolean;
  detalle: string | null;
  creado_en: Creado;
}

export interface TablaErroresNotificados {
  firma: string;
  primera_vez: Creado;
  ultima_vez: Creado;
  cantidad: Generated<number>;
}

export interface TablaTiposActividad {
  id: Generated<string>;
  grupo_id: string;
  nombre: string;
  color: string;
  requiere_autorizacion: Generated<boolean>;
  activo: Generated<boolean>;
  orden: Generated<number>;
  creado_en: Creado;
}

export interface TablaActividades {
  id: Generated<string>;
  grupo_id: string;
  tipo_id: string;
  nombre: string;
  inicio: Instante;
  fin: Instante;
  lugar: string | null;
  alcance: 'grupo' | 'rama' | 'equipo';
  rama_id: string | null;
  equipo_id: string | null;
  cancelada_en: Instante | null;
  creado_por: string | null;
  destino_avisos: ColumnType<Destino, string | undefined, string>;
  creado_en: Creado;
  actualizado_en: Creado;
}

export interface TablaInscripciones {
  actividad_id: string;
  ficha_id: string;
  grupo_id: string;
  confirmacion: Generated<'sinRespuesta' | 'va' | 'noVa'>;
  confirmacion_en: Instante | null;
  presente: Generated<boolean>;
  presente_en: Instante | null;
  autorizacion: Generated<'noPresentada' | 'presentada'>;
  autorizacion_fecha: string | null;
  autorizacion_en: Instante | null;
  autorizacion_archivo_id: string | null;
  creado_en: Creado;
}

export interface TablaAvisosActividad {
  id: Generated<string>;
  grupo_id: string;
  actividad_id: string;
  antelacion: Antelacion;
  enviar_en: Instante;
  enviado_en: Instante | null;
  omitido: Generated<boolean>;
  anulado_en: Instante | null;
}

export interface TablaFeriados {
  id: Generated<string>;
  grupo_id: string | null;
  fecha: string;
  nombre: string;
  actualizado_en: Creado;
}

export interface TablaRecordatorios {
  id: Generated<string>;
  usuario_id: string;
  grupo_id: string;
  fecha: string;
  hora: string | null;
  titulo: string;
  creado_en: Creado;
}

export interface TablaDispositivos {
  token: string;
  usuario_id: string;
  sesion_id: string;
  plataforma: 'android' | 'ios';
  actualizado_en: Creado;
}

export interface TablaPreferenciasAvisos {
  usuario_id: string;
  tipo: string;
  canal: string;
  activo: boolean;
}

export interface TablaAvisosManuales {
  id: Generated<string>;
  grupo_id: string;
  remitente_id: string | null;
  remitente_nombre: string;
  destino: ColumnType<Destino, string, string>;
  destino_nombre: string;
  canales: ColumnType<string[], string[], string[]>;
  importante: Generated<boolean>;
  titulo: string;
  texto: string;
  destinatarios: number;
  creado_en: Creado;
}

export interface TablaCumpleaniosAvisados {
  ficha_id: string;
  fecha: string;
}

export interface TablaCabecerasFicha {
  rama_id: string;
  grupo_id: string;
  nombre_grupo: string | null;
  nombre_comunidad: string | null;
  logo_archivo_id: string | null;
  educadores: ColumnType<EducadorCabecera[], string | undefined, string>;
  actualizado_en: Creado;
}

export interface TablaFichasActividad {
  id: Generated<string>;
  grupo_id: string;
  rama_id: string;
  actividad_id: string;
  estado: Generated<EstadoFichaActividad>;
  diagnostico: Generated<string>;
  por_que: Generated<string>;
  a_que_responde: Generated<string>;
  donde_necesidad: Generated<string>;
  por_que_lugar: Generated<string>;
  objetivos_educativos: ColumnType<string[], string[] | undefined, string[]>;
  objetivos_dirigente: ColumnType<string[], string[] | undefined, string[]>;
  areas: ColumnType<AreaFicha[], string | undefined, string>;
  grilla: ColumnType<FilaGrilla[], string | undefined, string>;
  pdf_archivo_id: string | null;
  pdf_final: Generated<boolean>;
  pdf_generado_en: Instante | null;
  creado_por: string | null;
  creado_en: Creado;
  actualizado_en: Creado;
}

/** Campos de RD-005, comunes a los anexos de la ficha y a los anexos individuales. */
export interface ColumnasContenidoAnexo {
  titulo: Generated<string>;
  categoria_id: string | null;
  edad_desde: number | null;
  edad_hasta: number | null;
  participantes: number | null;
  duracion_minutos: number | null;
  espacio: Generated<string>;
  educadores: Generated<string>;
  equipos: number | null;
  motivacion: Generated<string>;
  objetivos: Generated<string>;
  areas: Generated<string>;
  materiales: ColumnType<MaterialAnexo[], string | undefined, string>;
  desarrollo: Generated<string>;
}

export interface TablaAnexos extends ColumnasContenidoAnexo {
  id: Generated<string>;
  grupo_id: string;
  ficha_actividad_id: string;
  numero: number;
  asignado_a: string | null;
  completo: Generated<boolean>;
  actualizado_en: Creado;
}

export interface TablaAnexosIndividuales extends ColumnasContenidoAnexo {
  id: Generated<string>;
  grupo_id: string;
  rama_id: string;
  actividad_id: string | null;
  creado_por: string | null;
  asignado_a: string | null;
  completo: Generated<boolean>;
  pdf_archivo_id: string | null;
  creado_en: Creado;
  actualizado_en: Creado;
}

export interface BaseDeDatos {
  grupos: TablaGrupos;
  ramas: TablaRamas;
  archivos: TablaArchivos;
  equipos: TablaEquipos;
  usuarios: TablaUsuarios;
  miembros: TablaMiembros;
  enlaces: TablaEnlaces;
  sesiones: TablaSesiones;
  roles: TablaRoles;
  asignaciones: TablaAsignaciones;
  catalogo_valores: TablaCatalogoValores;
  campos_propios: TablaCamposPropios;
  fichas: TablaFichas;
  documentos: TablaDocumentos;
  historial: TablaHistorial;
  auditoria: TablaAuditoria;
  mails: TablaMails;
  errores_notificados: TablaErroresNotificados;
  tipos_actividad: TablaTiposActividad;
  actividades: TablaActividades;
  inscripciones: TablaInscripciones;
  avisos_actividad: TablaAvisosActividad;
  feriados: TablaFeriados;
  recordatorios: TablaRecordatorios;
  dispositivos: TablaDispositivos;
  preferencias_avisos: TablaPreferenciasAvisos;
  avisos_manuales: TablaAvisosManuales;
  cumpleanios_avisados: TablaCumpleaniosAvisados;
  cabeceras_ficha: TablaCabecerasFicha;
  fichas_actividad: TablaFichasActividad;
  anexos: TablaAnexos;
  anexos_individuales: TablaAnexosIndividuales;
}

export type Db = Kysely<BaseDeDatos>;
export type FilaFicha = Selectable<TablaFichas>;
export type FilaActividad = Selectable<TablaActividades>;
export type FilaFichaActividad = Selectable<TablaFichasActividad>;
export type FilaAnexo = Selectable<TablaAnexos>;
export type FilaAnexoIndividual = Selectable<TablaAnexosIndividuales>;
export type FilaRol = Selectable<TablaRoles>;

/**
 * SSL hacia la base (por ejemplo Supabase). Con DATABASE_SSL_CA (ruta al certificado raíz del
 * proveedor) se cifra y se verifica el servidor; DATABASE_SSL=sin-verificar cifra sin verificar,
 * solo como último recurso. La URL no debe traer `sslmode`, que tendría prioridad sobre esto.
 */
export function opcionesSsl(entorno: NodeJS.ProcessEnv = process.env): pg.PoolConfig['ssl'] {
  if (entorno.DATABASE_SSL_CA) return { ca: readFileSync(entorno.DATABASE_SSL_CA, 'utf8') };
  if (entorno.DATABASE_SSL === 'sin-verificar') return { rejectUnauthorized: false };
  return undefined;
}

/**
 * Las conexiones sin uso se conservan 5 minutos. Con los 10 segundos que trae pg, entre una corrida
 * de avisos y la siguiente (un minuto) no quedaba ninguna, el pooler de Supabase apagaba su pool y
 * a veces rechazaba la conexión que llegaba en ese momento (EMAXCONNSESSION, 57P01).
 */
export const CONEXION_SIN_USO_MS = 5 * 60 * 1000;

export function crearPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({ connectionString, max: 10, idleTimeoutMillis: CONEXION_SIN_USO_MS, keepAlive: true, ssl: opcionesSsl() });
  // Si la base corta una conexión sin uso, el pool la descarta y abre otra cuando haga falta.
  // Sin este manejador, ese corte tira abajo el proceso.
  pool.on('error', (e) => console.error('Se cortó una conexión sin uso con la base:', e.message));
  return pool;
}

export function crearDb(connectionString: string): Db {
  return new Kysely<BaseDeDatos>({ dialect: new PostgresDialect({ pool: crearPool(connectionString) }) });
}

export const json = (v: unknown): string => JSON.stringify(v);
