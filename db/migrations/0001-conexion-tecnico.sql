-- Conexión de WhatsApp por técnico (ADR 0004)
-- Agrega el modelo de datos del paso /conectar: token de invitación, estado y PIN.

-- whatsapp_number_id ya no es obligatorio: se completa recién al conectar.
ALTER TABLE clientes ALTER COLUMN whatsapp_number_id DROP NOT NULL;

ALTER TABLE clientes
  ADD COLUMN IF NOT EXISTS connect_token         TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS connect_token_expira  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS estado_conexion       TEXT NOT NULL DEFAULT 'sin_conectar',
  ADD COLUMN IF NOT EXISTS whatsapp_pin          TEXT;

-- Estados válidos de la conexión.
ALTER TABLE clientes DROP CONSTRAINT IF EXISTS clientes_estado_conexion_chk;
ALTER TABLE clientes ADD CONSTRAINT clientes_estado_conexion_chk
  CHECK (estado_conexion IN ('sin_conectar', 'conectado', 'error'));

-- Limpia el hack viejo de placeholder: las fichas sin conectar quedan con NULL.
UPDATE clientes
   SET whatsapp_number_id = NULL,
       estado_conexion    = 'sin_conectar'
 WHERE whatsapp_number_id LIKE 'PENDIENTE-%';

-- Las fichas que YA tienen número real se marcan conectadas.
UPDATE clientes
   SET estado_conexion = 'conectado'
 WHERE whatsapp_number_id IS NOT NULL
   AND estado_conexion = 'sin_conectar';
