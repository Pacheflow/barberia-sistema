-- Un único guardarraíl cubre handoff, respuesta manual y pausa de conversación.
CREATE FUNCTION barber_pause_revokes_intents() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.ai_enabled=false OR NEW.handoff_at IS NOT NULL THEN
  PERFORM set_config('barberia.intent_command','on',true);
  UPDATE barber_reservation_intent SET status='superseded',updated_at=now()
   WHERE organization_id=NEW.organization_id AND conversation_id=NEW.id
    AND status IN ('pending_delivery','awaiting_confirmation','confirmed');
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER barber_pause_revokes_intents AFTER UPDATE OF ai_enabled,handoff_at ON conversation
 FOR EACH ROW EXECUTE FUNCTION barber_pause_revokes_intents();