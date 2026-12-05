import { useLocalSearchParams } from 'expo-router';
import { useFichaActividad } from '../../../../lib/fichaActividad';
import { Aviso, Cargando, Pantalla } from '../../../../ui/componentes';
import { FormularioAnexo } from '../../../../ui/formulario-anexo';

/** RF-095 a RF-097: el educador asignado completa los campos de RD-005. */
export default function EditarAnexo() {
  const { id, anexoId } = useLocalSearchParams<{ id: string; anexoId: string }>();
  const { ficha, error } = useFichaActividad(id);
  if (error && !ficha) return <Pantalla><Aviso tipo="error">{error}</Aviso></Pantalla>;
  const anexo = ficha?.anexos.find((a) => a.id === anexoId);
  if (!ficha) return <Cargando />;
  if (!anexo) return <Pantalla><Aviso tipo="error">El anexo ya no existe.</Aviso></Pantalla>;
  return (
    <FormularioAnexo
      key={anexo.id}
      tituloPantalla={`Anexo ${anexo.numero}`}
      anexo={anexo}
      ruta={`/anexos/${anexo.id}`}
      categorias={ficha.categorias}
      usuarios={ficha.usuariosRama}
      equiposActivos={ficha.equiposActivos}
      editable={anexo.puedeEditar}
      puedeAsignar={ficha.permisos.editar}
      puedeEliminar={ficha.permisos.editar}
      confirmacionEliminar={{ titulo: `Eliminar anexo ${anexo.numero}`, mensaje: 'Se borra el anexo con todo lo que tiene cargado.' }}
    />
  );
}
