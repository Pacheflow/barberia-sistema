CREATE TABLE "barber_ai_usage" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"operation_id" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"calls" integer DEFAULT 1 NOT NULL,
	"result" text NOT NULL,
"occurred_at" timestamp DEFAULT now() NOT NULL,
	"basis" text NOT NULL,
	"recorded_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_values_ck" CHECK ("barber_ai_usage"."calls"=1 and "barber_ai_usage"."basis" in ('reported','simulated','unknown') and "barber_ai_usage"."result" in ('success','error','empty') and ("barber_ai_usage"."input_tokens" is null or "barber_ai_usage"."input_tokens">=0) and ("barber_ai_usage"."output_tokens" is null or "barber_ai_usage"."output_tokens">=0) and ("barber_ai_usage"."basis"<>'unknown' or ("barber_ai_usage"."input_tokens" is null and "barber_ai_usage"."output_tokens" is null)))
);
--> statement-breakpoint
CREATE TABLE "barber_channel_principal" (
	"organization_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"contact_id" text NOT NULL,
	"identity" text NOT NULL,
	"source" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "barber_channel_principal_organization_id_conversation_id_pk" PRIMARY KEY("organization_id","conversation_id"),
	CONSTRAINT "principal_source_ck" CHECK ("barber_channel_principal"."source" in ('simulator','whatsapp') and length("barber_channel_principal"."identity") between 1 and 150)
);
--> statement-breakpoint
CREATE TABLE "barber_reservation_intent" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"conversation_id" text NOT NULL,
	"contact_id" text NOT NULL,
	"purpose" text NOT NULL,
	"offer_token_hash" text,
	"offer_cipher" jsonb,
	"booking_id" text,
	"booking_version" integer,
	"status" text DEFAULT 'pending_delivery' NOT NULL,
	"summary" text NOT NULL,
	"terms" jsonb NOT NULL,
	"button_hash" text NOT NULL,
	"button_cipher" jsonb NOT NULL,
	"delivery_message_id" text,
	"confirmed_message_id" text,
	"expires_at" timestamp NOT NULL,
	"consumed_booking_id" text,
	"operation_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "intent_values_ck" CHECK ("barber_reservation_intent"."purpose" in ('create','reschedule','cancel') and "barber_reservation_intent"."status" in ('pending_delivery','awaiting_confirmation','confirmed','consumed','rejected','superseded','expired') and isfinite("barber_reservation_intent"."expires_at") and "barber_reservation_intent"."expires_at">"barber_reservation_intent"."created_at" and (("barber_reservation_intent"."purpose"='create' and "barber_reservation_intent"."booking_id" is null and "barber_reservation_intent"."booking_version" is null) or ("barber_reservation_intent"."purpose"<>'create' and "barber_reservation_intent"."booking_id" is not null and "barber_reservation_intent"."booking_version">0)) and ("barber_reservation_intent"."purpose"='cancel' or ("barber_reservation_intent"."offer_cipher" is not null and "barber_reservation_intent"."offer_token_hash" is not null)) and ("barber_reservation_intent"."status" not in ('awaiting_confirmation','confirmed','consumed') or "barber_reservation_intent"."delivery_message_id" is not null) and ("barber_reservation_intent"."status" not in ('confirmed','consumed') or "barber_reservation_intent"."confirmed_message_id" is not null) and ("barber_reservation_intent"."status"<>'consumed' or "barber_reservation_intent"."consumed_booking_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "message" ADD COLUMN "interactive_payload" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_usage_operation_uq" ON "barber_ai_usage" USING btree ("organization_id","operation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "intent_org_id_uq" ON "barber_reservation_intent" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "intent_confirm_message_uq" ON "barber_reservation_intent" USING btree ("organization_id","confirmed_message_id") WHERE "barber_reservation_intent"."confirmed_message_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "intent_operation_uq" ON "barber_reservation_intent" USING btree ("organization_id","conversation_id","operation_key");--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_org_id_uq" ON "conversation" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "message_org_id_uq" ON "message" USING btree ("organization_id","id");
--> statement-breakpoint
ALTER TABLE "barber_ai_usage" ADD CONSTRAINT "barber_ai_usage_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_ai_usage" ADD CONSTRAINT "ai_usage_conversation_fk" FOREIGN KEY ("organization_id","conversation_id") REFERENCES "public"."conversation"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_channel_principal" ADD CONSTRAINT "barber_channel_principal_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_channel_principal" ADD CONSTRAINT "principal_conversation_fk" FOREIGN KEY ("organization_id","conversation_id") REFERENCES "public"."conversation"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_channel_principal" ADD CONSTRAINT "principal_contact_fk" FOREIGN KEY ("organization_id","contact_id") REFERENCES "public"."contact"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_reservation_intent" ADD CONSTRAINT "barber_reservation_intent_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_reservation_intent" ADD CONSTRAINT "intent_principal_fk" FOREIGN KEY ("organization_id","conversation_id") REFERENCES "public"."barber_channel_principal"("organization_id","conversation_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_reservation_intent" ADD CONSTRAINT "intent_contact_fk" FOREIGN KEY ("organization_id","contact_id") REFERENCES "public"."contact"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_reservation_intent" ADD CONSTRAINT "intent_booking_fk" FOREIGN KEY ("organization_id","booking_id") REFERENCES "public"."booking"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_reservation_intent" ADD CONSTRAINT "intent_consumed_booking_fk" FOREIGN KEY ("organization_id","consumed_booking_id") REFERENCES "public"."booking"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_reservation_intent" ADD CONSTRAINT "intent_delivery_fk" FOREIGN KEY ("organization_id","delivery_message_id") REFERENCES "public"."message"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_reservation_intent" ADD CONSTRAINT "intent_confirmation_fk" FOREIGN KEY ("organization_id","confirmed_message_id") REFERENCES "public"."message"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint

CREATE INDEX "ai_usage_org_when_idx" ON "barber_ai_usage" USING btree ("organization_id","recorded_at");--> statement-breakpoint



CREATE INDEX "intent_conversation_idx" ON "barber_reservation_intent" USING btree ("organization_id","conversation_id","created_at");--> statement-breakpoint


--> statement-breakpoint
CREATE FUNCTION barber_verified_principal_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF coalesce(current_setting('barberia.verified_channel',true),'')<>NEW.source THEN RAISE EXCEPTION 'Solo adaptador verificado' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT 1 FROM conversation c JOIN contact ct ON ct.organization_id=c.organization_id AND ct.id=c.contact_id WHERE c.organization_id=NEW.organization_id AND c.id=NEW.conversation_id AND c.contact_id=NEW.contact_id AND ct.wa_identity=NEW.identity AND (NEW.source<>'simulator' OR (c.is_test AND NEW.identity LIKE 'sim:%'))) THEN RAISE EXCEPTION 'Identidad de canal incoherente' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER barber_verified_principal_guard BEFORE INSERT ON barber_channel_principal FOR EACH ROW EXECUTE FUNCTION barber_verified_principal_guard();
--> statement-breakpoint
CREATE TRIGGER barber_principal_immutable BEFORE UPDATE OR DELETE ON barber_channel_principal FOR EACH ROW EXECUTE FUNCTION barber_history_append_only();
--> statement-breakpoint
CREATE FUNCTION barber_intent_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF coalesce(current_setting('barberia.intent_command',true),'')<>'on' THEN RAISE EXCEPTION 'Usar comandos de intención' USING ERRCODE='23514'; END IF;
 IF NOT EXISTS(SELECT 1 FROM barber_channel_principal p WHERE p.organization_id=NEW.organization_id AND p.conversation_id=NEW.conversation_id AND p.contact_id=NEW.contact_id) THEN RAISE EXCEPTION 'Intención ajena' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' THEN
  IF (NEW.organization_id,NEW.conversation_id,NEW.contact_id,NEW.purpose,NEW.summary,NEW.terms,NEW.operation_key,NEW.expires_at,NEW.button_hash,NEW.booking_id,NEW.booking_version,NEW.offer_token_hash,NEW.button_cipher,NEW.offer_cipher) IS DISTINCT FROM (OLD.organization_id,OLD.conversation_id,OLD.contact_id,OLD.purpose,OLD.summary,OLD.terms,OLD.operation_key,OLD.expires_at,OLD.button_hash,OLD.booking_id,OLD.booking_version,OLD.offer_token_hash,OLD.button_cipher,OLD.offer_cipher) THEN RAISE EXCEPTION 'Términos de intención inmutables' USING ERRCODE='23514'; END IF;
  IF NEW.status<>OLD.status AND NOT((OLD.status='pending_delivery' AND NEW.status IN ('awaiting_confirmation','rejected','expired','superseded')) OR (OLD.status='awaiting_confirmation' AND NEW.status IN ('confirmed','rejected','expired','superseded')) OR (OLD.status='confirmed' AND NEW.status IN ('consumed','rejected','expired','superseded'))) THEN RAISE EXCEPTION 'Transición de intención inválida' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.status IN ('confirmed','consumed') AND NOT EXISTS(SELECT 1 FROM message m JOIN message d ON d.organization_id=m.organization_id AND d.id=NEW.delivery_message_id JOIN barber_channel_principal p ON p.organization_id=m.organization_id AND p.conversation_id=m.conversation_id WHERE m.organization_id=NEW.organization_id AND m.conversation_id=NEW.conversation_id AND m.id=NEW.confirmed_message_id AND m.direction='in' AND m.type='interactive' AND m.wa_message_id IS NOT NULL AND m.reply_to_wa_message_id=d.wa_message_id AND m.interactive_payload->>'intentId'=NEW.id AND m.interactive_payload->>'tokenHash'=NEW.button_hash AND m.interactive_payload->>'action'='confirm' AND m.interactive_payload->>'source'=p.source) THEN RAISE EXCEPTION 'Falta confirmación verificable del canal' USING ERRCODE='23514'; END IF;
 IF NEW.status='consumed' AND NOT EXISTS(SELECT 1 FROM booking b WHERE b.organization_id=NEW.organization_id AND b.id=NEW.consumed_booking_id AND b.contact_id=NEW.contact_id AND b.kind='session' AND b.agenda_version=2) THEN RAISE EXCEPTION 'Resultado ajeno a la intención' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER barber_intent_guard BEFORE INSERT OR UPDATE ON barber_reservation_intent FOR EACH ROW EXECUTE FUNCTION barber_intent_guard();
--> statement-breakpoint
CREATE TRIGGER barber_intent_no_delete BEFORE DELETE ON barber_reservation_intent FOR EACH ROW EXECUTE FUNCTION barber_history_append_only();
--> statement-breakpoint
CREATE TRIGGER barber_usage_append_only BEFORE UPDATE OR DELETE ON barber_ai_usage FOR EACH ROW EXECUTE FUNCTION barber_history_append_only();