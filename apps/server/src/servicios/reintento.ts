/** Errores de red y de Postgres (clase 08, 53300, 57P0x) que indican que falló la conexión, no la consulta. */
const CODIGOS_CONEXION = /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|08...|53300|57P0[123])$/;
/** Los que pg y el pooler de Supabase informan solo por el mensaje. */
const MENSAJES_CONEXION = /EMAXCONN|administrator command|Connection terminated|timeout exceeded when trying to connect/;

export function esErrorDeConexion(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const codigo = (error as { code?: unknown }).code;
  return (typeof codigo === 'string' && CODIGOS_CONEXION.test(codigo)) || MENSAJES_CONEXION.test(error.message);
}

/**
 * Repite la tarea si falla la conexión con la base, después de cada una de las esperas. Cualquier
 * otro error sale enseguida. Solo para tareas que se puedan repetir sin duplicar efectos.
 */
export async function conReintento<T>(tarea: () => Promise<T>, esperasMs: number[] = [1000, 3000]): Promise<T> {
  for (const espera of esperasMs) {
    try {
      return await tarea();
    } catch (e) {
      if (!esErrorDeConexion(e)) throw e;
      await new Promise((r) => setTimeout(r, espera));
    }
  }
  return tarea();
}
