CREATE TABLE "barber_agenda_operation" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"actor_id" text NOT NULL,
	"operation_type" text NOT NULL,
	"key" text NOT NULL,
	"request_hash" text NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "barber_block_group" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"target" text NOT NULL,
	"start_utc" timestamp NOT NULL,
	"end_utc" timestamp NOT NULL,
	"reason" text,
	"status" text DEFAULT 'active' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"actor_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"removed_at" timestamp,
	CONSTRAINT "barber_block_group_ck" CHECK ("barber_block_group"."target" in ('all','selected') and "barber_block_group"."status" in ('active','removed') and isfinite("barber_block_group"."start_utc") and isfinite("barber_block_group"."end_utc") and "barber_block_group"."end_utc">"barber_block_group"."start_utc" and "barber_block_group"."end_utc"<="barber_block_group"."start_utc"+interval '31 days' and "barber_block_group"."version">0 and ("barber_block_group"."reason" is null or length("barber_block_group"."reason")<=300))
);
--> statement-breakpoint
CREATE TABLE "barber_booking_event" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"booking_id" text NOT NULL,
	"version" integer NOT NULL,
	"action" text NOT NULL,
	"actor_id" text NOT NULL,
	"actor_role" text NOT NULL,
	"reason" text,
	"before" jsonb,
	"after" jsonb NOT NULL,
	"recorded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "barber_offer_professional" (
	"organization_id" text NOT NULL,
	"offer_id" text NOT NULL,
	"professional_id" text NOT NULL,
	"professional_version" integer NOT NULL,
	CONSTRAINT "barber_offer_professional_organization_id_offer_id_professional_id_pk" PRIMARY KEY("organization_id","offer_id","professional_id")
);
--> statement-breakpoint
CREATE TABLE "barber_slot_offer" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"actor_id" text NOT NULL,
	"purpose" text NOT NULL,
	"service_id" text NOT NULL,
	"booking_id" text,
	"booking_version" integer,
	"policy_revision" integer NOT NULL,
	"service_version" integer NOT NULL,
	"start_utc" timestamp NOT NULL,
	"expires_at" timestamp NOT NULL,
	"terms" jsonb NOT NULL,
	"consumed_booking_id" text,
	"consumed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "barber_offer_purpose_ck" CHECK (("barber_slot_offer"."purpose"='create' and "barber_slot_offer"."booking_id" is null and "barber_slot_offer"."booking_version" is null) or ("barber_slot_offer"."purpose"='reschedule' and "barber_slot_offer"."booking_id" is not null and "barber_slot_offer"."booking_version">0))
);
--> statement-breakpoint
ALTER TABLE "barber_agenda_policy" DROP CONSTRAINT "barber_policy_ck";--> statement-breakpoint
ALTER TABLE "booking" DROP CONSTRAINT "booking_v2_interval_ck";--> statement-breakpoint
ALTER TABLE "booking" DROP CONSTRAINT "booking_contact_id_contact_id_fk";
--> statement-breakpoint
ALTER TABLE "barber_agenda_policy" ADD COLUMN "no_show_grace_minutes" integer DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "block_group_id" text;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "creation_channel" text DEFAULT 'legacy_unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "attendance_confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "attendance_actor" text;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "actual_started_at" timestamp;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "actual_ended_at" timestamp;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "completed_recorded_at" timestamp;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "cancelled_at" timestamp;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "no_show_marked_at" timestamp;--> statement-breakpoint
CREATE UNIQUE INDEX "barber_operation_key_uq" ON "barber_agenda_operation" USING btree ("organization_id","actor_id","operation_type","key");--> statement-breakpoint
CREATE UNIQUE INDEX "barber_block_group_org_id_uq" ON "barber_block_group" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "barber_block_group_active_idx" ON "barber_block_group" USING btree ("organization_id","status","end_utc");--> statement-breakpoint
CREATE UNIQUE INDEX "barber_event_booking_version_uq" ON "barber_booking_event" USING btree ("organization_id","booking_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "barber_offer_token_uq" ON "barber_slot_offer" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "barber_offer_org_id_uq" ON "barber_slot_offer" USING btree ("organization_id","id");--> statement-breakpoint
CREATE INDEX "barber_offer_expiry_idx" ON "barber_slot_offer" USING btree ("organization_id","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "booking_org_id_uq" ON "booking" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "booking_group_professional_uq" ON "booking" USING btree ("organization_id","block_group_id","professional_id") WHERE "booking"."block_group_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "contact_org_id_uq" ON "contact" USING btree ("organization_id","id");--> statement-breakpoint
ALTER TABLE "barber_agenda_operation" ADD CONSTRAINT "barber_agenda_operation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_block_group" ADD CONSTRAINT "barber_block_group_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_booking_event" ADD CONSTRAINT "barber_booking_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_booking_event" ADD CONSTRAINT "barber_booking_event_organization_id_booking_id_booking_organization_id_id_fk" FOREIGN KEY ("organization_id","booking_id") REFERENCES "public"."booking"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_offer_professional" ADD CONSTRAINT "barber_offer_professional_organization_id_offer_id_barber_slot_offer_organization_id_id_fk" FOREIGN KEY ("organization_id","offer_id") REFERENCES "public"."barber_slot_offer"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_offer_professional" ADD CONSTRAINT "barber_offer_professional_organization_id_professional_id_professional_organization_id_id_fk" FOREIGN KEY ("organization_id","professional_id") REFERENCES "public"."professional"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_slot_offer" ADD CONSTRAINT "barber_slot_offer_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_slot_offer" ADD CONSTRAINT "barber_slot_offer_organization_id_service_id_service_organization_id_id_fk" FOREIGN KEY ("organization_id","service_id") REFERENCES "public"."service"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_slot_offer" ADD CONSTRAINT "barber_slot_offer_organization_id_booking_id_booking_organization_id_id_fk" FOREIGN KEY ("organization_id","booking_id") REFERENCES "public"."booking"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_slot_offer" ADD CONSTRAINT "barber_slot_offer_organization_id_consumed_booking_id_booking_organization_id_id_fk" FOREIGN KEY ("organization_id","consumed_booking_id") REFERENCES "public"."booking"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_contact_tenant_fk" FOREIGN KEY ("organization_id","contact_id") REFERENCES "public"."contact"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_group_tenant_fk" FOREIGN KEY ("organization_id","block_group_id") REFERENCES "public"."barber_block_group"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_contact_id_contact_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contact"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_agenda_policy" ADD CONSTRAINT "barber_policy_ck" CHECK ("barber_agenda_policy"."mode" in ('legacy','transition','barber') and "barber_agenda_policy"."timezone" = 'America/Asuncion' and "barber_agenda_policy"."step_minutes" between 1 and 120 and "barber_agenda_policy"."min_notice_minutes" between 0 and 43200 and "barber_agenda_policy"."max_days_ahead" between 1 and 365 and "barber_agenda_policy"."revision" > 0 and "barber_agenda_policy"."no_show_grace_minutes" between 0 and 1440);--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v2_result_ck" CHECK ("booking"."agenda_version"=1 or ("booking"."creation_channel" in ('panel_manual','legacy_unknown') and ("booking"."kind"<>'block' or ("booking"."actual_started_at" is null and "booking"."actual_ended_at" is null and "booking"."completed_recorded_at" is null and "booking"."status" in ('agendada','cancelada'))) and ("booking"."actual_started_at" is null or (isfinite("booking"."actual_started_at") and "booking"."actual_started_at">="booking"."scheduled_at")) and ("booking"."actual_ended_at" is null or ("booking"."actual_started_at" is not null and isfinite("booking"."actual_ended_at") and "booking"."actual_ended_at">"booking"."actual_started_at")) and ("booking"."origin"<>'native' or "booking"."kind"<>'session' or "booking"."status"<>'realizada' or ("booking"."actual_started_at" is not null and "booking"."actual_ended_at" is not null and "booking"."completed_recorded_at" is not null))));--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v2_interval_ck" CHECK ("booking"."agenda_version" = 1 or ("booking"."professional_id" is not null and "booking"."ends_at_utc" is not null and "booking"."occupied_until_utc" is not null and isfinite("booking"."scheduled_at") and isfinite("booking"."ends_at_utc") and isfinite("booking"."occupied_until_utc") and (("booking"."kind" = 'session' and "booking"."duration_minutes" between 5 and 600) or ("booking"."kind" = 'block' and "booking"."duration_minutes" between 1 and 44640)) and "booking"."buffer_after_minutes" between 0 and 120 and "booking"."ends_at_utc" = "booking"."scheduled_at" + "booking"."duration_minutes" * interval '1 minute' and "booking"."occupied_until_utc" = greatest("booking"."ends_at_utc",coalesce("booking"."actual_ended_at","booking"."ends_at_utc")) + "booking"."buffer_after_minutes" * interval '1 minute'));--> statement-breakpoint
-- Historia inmutable: correcciones son eventos nuevos, nunca UPDATE/DELETE.
CREATE FUNCTION barber_history_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'El historial de turnos es append-only' USING ERRCODE='23514'; END $$;
--> statement-breakpoint
CREATE TRIGGER barber_history_append_only BEFORE UPDATE OR DELETE ON barber_booking_event FOR EACH ROW EXECUTE FUNCTION barber_history_append_only();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION barber_booking_mode_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE agenda_mode text;
BEGIN
  -- Mismo orden de bloqueo usado por catálogo/configuración y futuro comando V2.
  PERFORM 1 FROM organization WHERE id=NEW.organization_id FOR UPDATE;
  SELECT mode INTO agenda_mode FROM barber_agenda_policy WHERE organization_id=NEW.organization_id;
  IF TG_OP='UPDATE' AND (OLD.agenda_version<>NEW.agenda_version OR OLD.organization_id<>NEW.organization_id OR OLD.is_test<>NEW.is_test) THEN
    RAISE EXCEPTION 'No convertir versión, negocio ni capacidad real/prueba por actualización ordinaria' USING ERRCODE='23514';
  END IF;
  IF NEW.agenda_version=1 AND coalesce(agenda_mode,'legacy')<>'legacy' THEN
    RAISE EXCEPTION 'Escritores legacy deshabilitados; reservas V2 pendientes de Fase 3' USING ERRCODE='23514';
  END IF;
  IF NEW.agenda_version=2 AND coalesce(agenda_mode,'legacy')='legacy' THEN
    RAISE EXCEPTION 'Transición legacy no realizada' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.origin<>OLD.origin OR NEW.creation_channel<>OLD.creation_channel OR NEW.source<>OLD.source) THEN
    RAISE EXCEPTION 'El origen de creación es inmutable' USING ERRCODE='23514';
  END IF;
  IF NEW.agenda_version=2 AND NEW.origin='native' AND coalesce(current_setting('barberia.command_v2',true),'')<>'on' THEN
    RAISE EXCEPTION 'Las ocupaciones nativas V2 se escriben solo mediante comandos transaccionales' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND OLD.agenda_version=2 AND OLD.origin='native' AND (NEW.service_id IS DISTINCT FROM OLD.service_id OR NEW.contact_id IS DISTINCT FROM OLD.contact_id) THEN
    RAISE EXCEPTION 'Cambiar servicio o cliente requiere una reserva nueva' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;