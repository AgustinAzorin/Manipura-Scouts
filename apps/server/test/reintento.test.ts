import { describe, expect, it, vi } from 'vitest';
import { CONEXION_SIN_USO_MS, crearPool } from '../src/db';
import { conReintento, esErrorDeConexion } from '../src/servicios/reintento';

const conCodigo = (mensaje: string, code: string) => Object.assign(new Error(mensaje), { code });

describe('Reintento ante cortes de la base', () => {
  it('reconoce los errores de conexión vistos en producción', () => {
    expect(esErrorDeConexion(new Error('(EMAXCONNSESSION) max clients reached in session mode - max clients are limited to pool_size: 15'))).toBe(true);
    expect(esErrorDeConexion(new Error('terminating connection due to administrator command'))).toBe(true);
    expect(esErrorDeConexion(Object.assign(new AggregateError([], ''), { code: 'ETIMEDOUT' }))).toBe(true);
  });

  it('no confunde errores de la consulta ni del código', () => {
    expect(esErrorDeConexion(conCodigo('duplicate key value', '23505'))).toBe(false);
    expect(esErrorDeConexion(new TypeError('x is not a function'))).toBe(false);
    expect(esErrorDeConexion('texto')).toBe(false);
  });

  it('repite hasta que la conexión vuelve', async () => {
    const tarea = vi.fn().mockRejectedValueOnce(conCodigo('corte', '57P01')).mockRejectedValueOnce(conCodigo('corte', 'ECONNRESET')).mockResolvedValue('ok');
    await expect(conReintento(tarea, [0, 0])).resolves.toBe('ok');
    expect(tarea).toHaveBeenCalledTimes(3);
  });

  it('si la conexión no vuelve, sale el último error', async () => {
    const tarea = vi.fn().mockRejectedValue(conCodigo('corte', '57P01'));
    await expect(conReintento(tarea, [0, 0])).rejects.toThrow('corte');
    expect(tarea).toHaveBeenCalledTimes(3);
  });

  it('no repite otros errores', async () => {
    const tarea = vi.fn().mockRejectedValue(conCodigo('duplicada', '23505'));
    await expect(conReintento(tarea, [0, 0])).rejects.toThrow('duplicada');
    expect(tarea).toHaveBeenCalledTimes(1);
  });
});

describe('Pool de conexiones', () => {
  it('conserva las conexiones entre corridas y sobrevive a un corte sin uso', async () => {
    const pool = crearPool('postgres://nadie@localhost:1/nada');
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(CONEXION_SIN_USO_MS).toBeGreaterThan(60_000);
    expect(pool.options.idleTimeoutMillis).toBe(CONEXION_SIN_USO_MS);
    expect(() => pool.emit('error', new Error('corte'), undefined as never)).not.toThrow();
    expect(consola).toHaveBeenCalledOnce();
    consola.mockRestore();
    await pool.end();
  });
});
