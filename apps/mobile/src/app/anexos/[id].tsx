import { useLocalSearchParams } from 'expo-router';
import { Platform, View } from 'react-native';
import { fechaAR, formatearFecha, type AnexoIndividualDTO } from '@scouttracker/shared';
import { useAccion } from '../../lib/carga';
import { useDatos } from '../../lib/datos';
import { compartirPdfAnexo, useAnexoIndividual, verPdfAnexo } from '../../lib/fichaActividad';
import { Aviso, Boton, Cargando, Dato, Pantalla, Parrafo, Tarjeta } from '../../ui/componentes';
import { FormularioAnexo } from '../../ui/formulario-anexo';
import { espacio } from '../../ui/tema';

/** Anexo individual: se completa como un anexo de la ficha y tiene su propio PDF. */
export default function AnexoIndividual() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { anexo, error } = useAnexoIndividual(id);
  if (error && !anexo) return <Pantalla><Aviso tipo="error">{error}</Aviso></Pantalla>;
  if (!anexo) return <Cargando />;
  return (
    <FormularioAnexo
      key={`${anexo.id}:${anexo.actualizadoEn}`}
      tituloPantalla={anexo.titulo.trim() || 'Anexo'}
      anexo={anexo}
      ruta={`/anexos-individuales/${anexo.id}`}
      categorias={anexo.categorias}
      usuarios={anexo.usuariosRama}
      equiposActivos={anexo.equiposActivos}
      editable={anexo.permisos.editar}
      puedeAsignar={anexo.permisos.asignar}
      puedeEliminar={anexo.permisos.eliminar}
      confirmacionEliminar={{ titulo: 'Eliminar anexo', mensaje: 'Se borra el anexo con todo lo que tiene cargado y su PDF. Las copias en Fichas de Actividad no cambian.' }}
      encabezado={<Resumen anexo={anexo} />}
    />
  );
}

function Resumen({ anexo }: { anexo: AnexoIndividualDTO }) {
  const { sinConexion } = useDatos();
  const { ocupado, mensaje, ejecutar } = useAccion();
  const nombreArchivo = `Anexo - ${anexo.titulo.trim() || 'sin título'}.pdf`;
  return (
    <Tarjeta>
      <Dato etiqueta="Rama" valor={anexo.ramaNombre} />
      {anexo.actividad ? <Dato etiqueta="Actividad" valor={`${anexo.actividad.nombre} · ${formatearFecha(fechaAR(anexo.actividad.inicio))}`} /> : null}
      {anexo.creadoPor ? <Dato etiqueta="Lo creó" valor={anexo.creadoPor.nombre} /> : null}
      {mensaje ? <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso> : null}
      <View style={{ gap: espacio.s, marginTop: espacio.s }}>
        <Boton
          titulo={Platform.OS === 'web' ? 'Descargar PDF' : 'Compartir PDF'}
          variante="secundario"
          onPress={() => void ejecutar('compartir', () => compartirPdfAnexo(anexo.id, nombreArchivo))}
          cargando={ocupado === 'compartir'}
          deshabilitado={sinConexion}
        />
        <Boton titulo="Ver PDF" variante="texto" onPress={() => void ejecutar('ver', () => verPdfAnexo(anexo.id))} cargando={ocupado === 'ver'} deshabilitado={sinConexion} />
      </View>
      <Parrafo suave>
        {anexo.completo ? 'El PDF sale con lo último que guardaste.' : 'Mientras no esté completo, el PDF sale con la marca BORRADOR.'} Guardá los cambios antes de generarlo.
      </Parrafo>
    </Tarjeta>
  );
}
