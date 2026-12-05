import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';
import { fechaAR, formatearFecha, type AnexoPendienteDTO } from '@scouttracker/shared';
import { useDatos } from '../lib/datos';
import { useAnexosPendientes } from '../lib/fichaActividad';
import { Aviso, ItemMenu, Pantalla, Parrafo } from '../ui/componentes';

const tituloDe = (a: AnexoPendienteDTO) => {
  const titulo = a.titulo.trim();
  if (a.tipo === 'ficha') return `Anexo ${a.numero}${titulo ? ` · ${titulo}` : ''}`;
  return titulo || 'Anexo sin título';
};

const detalleDe = (a: AnexoPendienteDTO) => {
  const actividad = a.actividadNombre && a.inicio ? `${a.actividadNombre} · ${formatearFecha(fechaAR(a.inicio))}` : null;
  if (a.tipo === 'ficha') return actividad ?? '';
  return actividad ? `Anexo suelto · ${actividad}` : 'Banco de anexos';
};

/** RF-095: anexos asignados al usuario que todavía tiene que completar, de fichas o individuales. */
export default function AnexosPendientes() {
  const router = useRouter();
  const { sinConexion } = useDatos();
  const { anexos, recargar } = useAnexosPendientes();
  useFocusEffect(
    useCallback(() => {
      void recargar();
    }, [recargar]),
  );
  return (
    <Pantalla>
      {sinConexion ? <Aviso tipo="aviso">Sin conexión: los anexos se completan solo con conexión.</Aviso> : null}
      {anexos.length === 0 ? <Parrafo suave>No tenés anexos para completar.</Parrafo> : null}
      <View>
        {anexos.map((a) => (
          <ItemMenu
            key={a.id}
            titulo={tituloDe(a)}
            detalle={detalleDe(a)}
            onPress={() => router.push(a.tipo === 'ficha' ? `/ficha-actividad/${a.fichaActividadId}/anexo/${a.id}` : `/anexos/${a.id}`)}
          />
        ))}
      </View>
    </Pantalla>
  );
}
