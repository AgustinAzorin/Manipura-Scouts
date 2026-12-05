import { useLocalSearchParams } from 'expo-router';
import { tienePermiso } from '@scouttracker/shared';
import { useActividad } from '../../../lib/actividades';
import { useDatos } from '../../../lib/datos';
import { useAnexosIndividuales } from '../../../lib/fichaActividad';
import { useSesion } from '../../../lib/sesion';
import { Aviso, Cargando, Pantalla, Parrafo } from '../../../ui/componentes';
import { ListaAnexosIndividuales } from '../../../ui/lista-anexos';

/**
 * Anexos de una actividad que no necesita la Ficha de Actividad completa (por ejemplo, la reunión
 * del sábado). Quedan también en el banco del grupo.
 */
export default function AnexosDeActividad() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { contexto } = useSesion();
  const { sinConexion } = useDatos();
  const { actividad } = useActividad(id);
  const { anexos, error } = useAnexosIndividuales(contexto?.grupoId, id);
  if (error && !anexos) return <Pantalla><Aviso tipo="error">{error}</Aviso></Pantalla>;
  if (!anexos || !contexto) return <Cargando />;
  const puedeCrear = tienePermiso(contexto.permisos, 'fichaActividad', 'crear') && !sinConexion && !actividad?.canceladaEn;
  return (
    <Pantalla>
      {sinConexion ? <Aviso tipo="aviso">Sin conexión: los anexos se cargan y se completan solo con conexión.</Aviso> : null}
      <Parrafo suave>
        Anexos sueltos de {actividad ? `"${actividad.nombre}"` : 'la actividad'}, sin armar la Ficha de Actividad. Cada uno tiene su PDF y queda también en el banco de anexos del grupo.
      </Parrafo>
      <ListaAnexosIndividuales anexos={anexos} crear={puedeCrear ? { actividadId: id, ramaId: contexto.ramaId } : null} conActividad={false} textoVacio="La actividad todavía no tiene anexos." />
    </Pantalla>
  );
}
