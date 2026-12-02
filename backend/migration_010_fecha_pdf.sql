-- Migración 010 de EnvioBot Full: fecha del último PDF cargado de cada colecta.
-- Columna nueva en inbound_shipments (admite vacío): pdf_fecha, cuándo se creó el PDF de instrucciones que se cargó por última vez.
-- Sirve para no pisar una colecta con un PDF más viejo que el que ya se cargó. Sin ella el panel funciona igual, sin ese control.
-- NO aplicar con el servicio prendido. Orden: apagar enviobot-full, respaldo, aplicar, prender, verificar.
-- Se puede correr dos veces sin efecto.
SET SESSION lock_wait_timeout = 10;

SET @sql = IF((SELECT COUNT(*) FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'inbound_shipments' AND COLUMN_NAME = 'pdf_fecha') = 0,
    'ALTER TABLE inbound_shipments ADD COLUMN pdf_fecha DATETIME NULL',
    'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
