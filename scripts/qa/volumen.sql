-- Parte 2 — volumen realista para medir (solo base QA piedra_qa; no toca código).
-- 3000 clientes, 1500 conversaciones × 20 mensajes, ~4000 turnos sin choques
-- (180 días pasados realizados y cobrados + 30 días futuros agendados).
BEGIN;
-- Igual que los comandos de agenda (barber_booking_mode_guard); el no-solapamiento sigue activo.
SET LOCAL barberia.command_v2 = 'on';

CREATE TEMP TABLE ctx AS
SELECT o.id AS org,
       (SELECT actor_id FROM service_payment LIMIT 1) AS actor,
       (SELECT id FROM booking WHERE status = 'realizada' AND entry_kind = 'walk_in' AND time_basis = 'actual' AND kind = 'session' AND service_id IS NOT NULL ORDER BY id LIMIT 1) AS t_hecho,
       (SELECT id FROM booking WHERE status = 'agendada' AND entry_kind = 'scheduled' AND kind = 'session' AND service_id IS NOT NULL ORDER BY id LIMIT 1) AS t_futuro
FROM organization o LIMIT 1;

-- Clientes
INSERT INTO contact (id, organization_id, phone, name, wa_identity, channel, created_at, updated_at)
SELECT 'qa_c_' || i, (SELECT org FROM ctx), '+5959' || lpad(i::text, 8, '0'),
       (ARRAY['Juan','María','Carlos','Lucía','Pedro','Sofía','Diego','Valentina','Luis','Camila','Jorge','Paula','Andrés','Rocío','Mateo'])[1 + i % 15]
       || ' ' || (ARRAY['Benítez','González','Ramírez','Duarte','Fernández','Acosta','Villalba','Ortiz','Giménez','Martínez','Cáceres','Rojas'])[1 + (i / 15) % 12]
       || ' ' || i,
       '5959' || lpad(i::text, 8, '0'), 'whatsapp',
       now() - (i || ' hours')::interval, now() - (i || ' hours')::interval
FROM generate_series(1, 3000) i;

-- Conversaciones y mensajes
INSERT INTO conversation (id, organization_id, contact_id, last_inbound_at, last_message_at, unread_count, created_at, updated_at)
SELECT 'qa_v_' || i, (SELECT org FROM ctx), 'qa_c_' || i,
       now() - (i * 7 || ' minutes')::interval, now() - (i * 7 || ' minutes')::interval,
       CASE WHEN i % 5 = 0 THEN 2 ELSE 0 END,
       now() - (i * 7 + 2000 || ' minutes')::interval, now() - (i * 7 || ' minutes')::interval
FROM generate_series(1, 1500) i;

INSERT INTO message (id, organization_id, conversation_id, direction, type, text, status, created_at, wa_timestamp, origin)
SELECT 'qa_m_' || i || '_' || k, (SELECT org FROM ctx), 'qa_v_' || i,
       CASE WHEN k % 2 = 0 THEN 'in' ELSE 'out' END, 'text',
       CASE WHEN k % 2 = 0 THEN 'Hola, ¿tienen lugar para un corte el sábado?' ELSE 'Sí, tenemos a las 10:00 o a las 11:30. ¿Cuál te queda mejor?' END,
       CASE WHEN k % 2 = 0 THEN 'delivered' ELSE 'read' END,
       now() - (i * 7 + (20 - k) * 3 || ' minutes')::interval,
       now() - (i * 7 + (20 - k) * 3 || ' minutes')::interval,
       'operator'
FROM generate_series(1, 1500) i, generate_series(1, 20) k;

-- Turnos: se clona un turno real (realizado / agendado) y se corre en el tiempo.
-- 3 profesionales × 7 por día cada 75 min desde las 08:00 de Asunción (11:00 UTC).
CREATE TEMP TABLE nb AS
SELECT b.*, d AS _dia, s AS _slot, p.id AS _pro, p.name AS _pro_nombre,
       row_number() OVER () AS _n
FROM booking b
CROSS JOIN ctx
CROSS JOIN (SELECT id, name FROM professional WHERE organization_id = (SELECT org FROM ctx) ORDER BY name LIMIT 3) p
CROSS JOIN generate_series(-180, 30) d
CROSS JOIN generate_series(0, 6) s
WHERE b.id = CASE WHEN d < 0 THEN ctx.t_hecho ELSE ctx.t_futuro END
  AND (d <= -4 OR d >= 3)                     -- no pisar los turnos del sembrado (16–19/12)
  AND (d < 0 OR s % 2 = 0);                   -- futuro: menos lleno

ALTER TABLE nb ADD COLUMN _shift interval;
UPDATE nb SET _shift = (timestamp '2026-12-18 11:00' + (_dia || ' days')::interval + (_slot * 75 || ' minutes')::interval) - scheduled_at;
UPDATE nb SET
  id = 'qa_b_' || _n,
  professional_id = _pro,
  professional_name_snapshot = _pro_nombre,
  contact_id = 'qa_c_' || (1 + (_n * 37) % 3000),
  scheduled_at = scheduled_at + _shift,
  ends_at_utc = ends_at_utc + _shift,
  occupied_until_utc = occupied_until_utc + _shift,
  extended_until_utc = extended_until_utc + _shift,
  actual_started_at = actual_started_at + _shift,
  actual_ended_at = actual_ended_at + _shift,
  completed_recorded_at = completed_recorded_at + _shift,
  attendance_confirmed_at = attendance_confirmed_at + _shift,
  created_at = created_at + _shift,
  updated_at = updated_at + _shift;

DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) INTO cols
  FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'booking';
  EXECUTE format('INSERT INTO booking (%s) SELECT %s FROM nb', cols, cols);
END $$;

-- Cobros de los realizados
INSERT INTO service_payment (id, organization_id, booking_id, amount, currency, method, paid_at, status, actor_id, created_at, updated_at)
SELECT 'qa_p_' || _n, organization_id, id, coalesce(price_amount_snapshot, 50000), 'PYG',
       (ARRAY['cash','transfer','card'])[1 + _n % 3], coalesce(actual_ended_at, ends_at_utc), 'valid', (SELECT actor FROM ctx),
       coalesce(actual_ended_at, ends_at_utc), coalesce(actual_ended_at, ends_at_utc)
FROM nb WHERE status = 'realizada';

ANALYZE contact; ANALYZE conversation; ANALYZE message; ANALYZE booking; ANALYZE service_payment;
COMMIT;

SELECT (SELECT count(*) FROM contact) AS clientes, (SELECT count(*) FROM conversation) AS conversaciones,
       (SELECT count(*) FROM message) AS mensajes, (SELECT count(*) FROM booking) AS turnos,
       (SELECT count(*) FROM service_payment) AS cobros;
