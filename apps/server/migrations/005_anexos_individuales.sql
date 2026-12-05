-- Anexos individuales: anexos que no son parte de una Ficha de Actividad. Forman el banco de
-- dinámicas del grupo y, si tienen actividad, describen esa actividad sin armar la ficha entera.
-- La rama da el catálogo de categorías, los usuarios a los que se asigna y la cantidad de equipos.
CREATE TABLE anexos_individuales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id uuid NOT NULL REFERENCES grupos (id) ON DELETE CASCADE,
  rama_id uuid NOT NULL REFERENCES ramas (id) ON DELETE CASCADE,
  -- Si se borra la actividad, el anexo queda en el banco.
  actividad_id uuid REFERENCES actividades (id) ON DELETE SET NULL,
  creado_por uuid REFERENCES usuarios (id) ON DELETE SET NULL,
  asignado_a uuid REFERENCES usuarios (id) ON DELETE SET NULL,
  -- Los mismos campos que los anexos de la ficha (RD-005).
  titulo text NOT NULL DEFAULT '',
  categoria_id uuid REFERENCES catalogo_valores (id) ON DELETE SET NULL,
  edad_desde integer,
  edad_hasta integer,
  participantes integer,
  duracion_minutos integer,
  espacio text NOT NULL DEFAULT '',
  educadores text NOT NULL DEFAULT '',
  equipos integer,
  motivacion text NOT NULL DEFAULT '',
  objetivos text NOT NULL DEFAULT '',
  areas text NOT NULL DEFAULT '',
  materiales jsonb NOT NULL DEFAULT '[]',
  desarrollo text NOT NULL DEFAULT '',
  completo boolean NOT NULL DEFAULT false,
  -- Solo el último PDF generado.
  pdf_archivo_id uuid REFERENCES archivos (id) ON DELETE SET NULL,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON anexos_individuales (grupo_id);
CREATE INDEX ON anexos_individuales (actividad_id);
CREATE INDEX ON anexos_individuales (asignado_a) WHERE NOT completo;
