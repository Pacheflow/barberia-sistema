-- Parte 5: la IA agenda dentro del chat solo desde Profesional. Medio conserva
-- WhatsApp con IA, que manda a la página de reservas. Re-ejecutable: no
-- duplica el módulo si ya está.
UPDATE "plan"
SET "modules" = "modules" || '["reservar_en_chat"]'::jsonb, "updated_at" = now()
WHERE "id" IN ('profesional', 'premium')
  AND NOT ("modules" ? 'reservar_en_chat');
