import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { fechaAR, formatearFecha, normalizarTexto, type AnexoIndividualResumenDTO } from '@scouttracker/shared';
import { api, mensajeDeError } from '../lib/api';
import { Aviso, Boton, Campo, ItemMenu, Parrafo } from './componentes';

/** Detalle de un anexo individual en una lista: categoría, rama, actividad y estado. */
function detalle(a: AnexoIndividualResumenDTO, conActividad: boolean): string {
  return [
    a.categoria,
    a.ramaNombre,
    conActividad && a.actividad ? `${a.actividad.nombre} (${formatearFecha(fechaAR(a.actividad.inicio))})` : null,
    a.completo ? 'Completo' : a.asignadoA ? `Pendiente · lo completa ${a.asignadoA.nombre}` : 'Pendiente',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Lista de anexos individuales con búsqueda por título y el botón para crear uno nuevo, que lleva
 * directo a completarlo.
 */
export function ListaAnexosIndividuales({
  anexos,
  crear,
  conActividad,
  textoVacio,
}: {
  anexos: AnexoIndividualResumenDTO[];
  /** Cuerpo para crear uno nuevo; null si el usuario no puede crear. */
  crear: Record<string, unknown> | null;
  conActividad: boolean;
  textoVacio: string;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState('');
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const filtro = normalizarTexto(busqueda);
  const lista = filtro ? anexos.filter((a) => normalizarTexto(a.titulo).includes(filtro) || normalizarTexto(a.categoria ?? '').includes(filtro)) : anexos;

  const nuevo = async () => {
    if (!crear) return;
    setCreando(true);
    setError(null);
    try {
      const a = await api.post<{ id: string }>('/anexos-individuales', crear);
      router.push(`/anexos/${a.id}`);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setCreando(false);
    }
  };

  return (
    <>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {crear ? <Boton titulo="Nuevo anexo" onPress={() => void nuevo()} cargando={creando} /> : null}
      {anexos.length > 5 ? <Campo etiqueta="Buscar por título o categoría" value={busqueda} onChangeText={setBusqueda} autoCorrect={false} /> : null}
      {lista.length === 0 ? <Parrafo suave>{anexos.length ? 'Ningún anexo coincide.' : textoVacio}</Parrafo> : null}
      <View>
        {lista.map((a) => (
          <ItemMenu key={a.id} titulo={a.titulo.trim() || 'Anexo sin título'} detalle={detalle(a, conActividad)} onPress={() => router.push(`/anexos/${a.id}`)} />
        ))}
      </View>
    </>
  );
}
