import { tienePermiso } from '@scouttracker/shared';
import { useDatos } from '../../lib/datos';
import { useAnexosIndividuales } from '../../lib/fichaActividad';
import { useSesion } from '../../lib/sesion';
import { Aviso, Cargando, Pantalla, Parrafo } from '../../ui/componentes';
import { ListaAnexosIndividuales } from '../../ui/lista-anexos';

/**
 * Banco de anexos del grupo: dinámicas sueltas que se cargan cuando sea, se completan, se
 * exportan en PDF y se copian a cualquier Ficha de Actividad. Requiere conexión.
 */
export default function BancoDeAnexos() {
  const { contexto } = useSesion();
  const { sinConexion } = useDatos();
  const { anexos, error } = useAnexosIndividuales(contexto?.grupoId);
  if (!contexto) return <Pantalla><Aviso tipo="info">Elegí una rama para ver el banco de anexos.</Aviso></Pantalla>;
  if (error && !anexos) return <Pantalla><Aviso tipo="error">{error}</Aviso></Pantalla>;
  if (!anexos) return <Cargando />;
  const puedeCrear = tienePermiso(contexto.permisos, 'fichaActividad', 'crear') && !sinConexion;
  return (
    <Pantalla>
      {sinConexion ? <Aviso tipo="aviso">Sin conexión: los anexos se cargan y se completan solo con conexión.</Aviso> : null}
      <Parrafo suave>
        Los anexos del banco son de todo el grupo. Se pueden asignar a un educador, exportar en PDF y copiar a cualquier Ficha de Actividad. Los nuevos se crean en
        la rama {contexto.ramaNombre}.
      </Parrafo>
      <ListaAnexosIndividuales anexos={anexos} crear={puedeCrear ? { ramaId: contexto.ramaId } : null} conActividad textoVacio="Todavía no hay anexos en el banco del grupo." />
    </Pantalla>
  );
}
