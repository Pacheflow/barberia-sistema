CREATE TABLE "barber_agenda_policy" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"mode" text DEFAULT 'legacy' NOT NULL,
	"timezone" text DEFAULT 'America/Asuncion' NOT NULL,
	"step_minutes" integer DEFAULT 15 NOT NULL,
	"min_notice_minutes" integer DEFAULT 0 NOT NULL,
	"max_days_ahead" integer DEFAULT 30 NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "barber_policy_ck" CHECK ("barber_agenda_policy"."mode" in ('legacy','transition','barber') and "barber_agenda_policy"."timezone" = 'America/Asuncion' and "barber_agenda_policy"."step_minutes" between 1 and 120 and "barber_agenda_policy"."min_notice_minutes" between 0 and 43200 and "barber_agenda_policy"."max_days_ahead" between 1 and 365 and "barber_agenda_policy"."revision" > 0)
);
--> statement-breakpoint
CREATE TABLE "schedule_day_override" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"scope" text NOT NULL,
	"professional_id" text,
	"day" date NOT NULL,
	"mode" text NOT NULL,
	"intervals" jsonb NOT NULL,
	"reason" text,
	CONSTRAINT "schedule_override_ck" CHECK ("schedule_day_override"."scope" in ('shop','professional') and (("schedule_day_override"."scope" = 'shop' and "schedule_day_override"."professional_id" is null) or ("schedule_day_override"."scope" = 'professional' and "schedule_day_override"."professional_id" is not null)) and "schedule_day_override"."mode" in ('closed','replace') and jsonb_typeof("schedule_day_override"."intervals") = 'array' and ("schedule_day_override"."mode" != 'closed' or "schedule_day_override"."intervals" = '[]'::jsonb) and ("schedule_day_override"."reason" is null or length("schedule_day_override"."reason") <= 300))
);
--> statement-breakpoint
CREATE TABLE "schedule_weekly_interval" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"scope" text NOT NULL,
	"professional_id" text,
	"weekday" integer NOT NULL,
	"start_minute" integer NOT NULL,
	"end_minute" integer NOT NULL,
	CONSTRAINT "schedule_weekly_ck" CHECK ("schedule_weekly_interval"."scope" in ('shop','professional') and (("schedule_weekly_interval"."scope" = 'shop' and "schedule_weekly_interval"."professional_id" is null) or ("schedule_weekly_interval"."scope" = 'professional' and "schedule_weekly_interval"."professional_id" is not null)) and "schedule_weekly_interval"."weekday" between 0 and 6 and "schedule_weekly_interval"."start_minute" >= 0 and "schedule_weekly_interval"."start_minute" < "schedule_weekly_interval"."end_minute" and "schedule_weekly_interval"."end_minute" <= 1440)
);
--> statement-breakpoint
DROP INDEX "booking_org_active_slot_uq";--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "agenda_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "professional_id" text;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "service_id" text;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "professional_name_snapshot" text;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "service_name_snapshot" text;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "price_amount_snapshot" numeric;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "currency_snapshot" text;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "counts_as_haircut_snapshot" boolean;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "buffer_after_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "ends_at_utc" timestamp;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "occupied_until_utc" timestamp;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "origin" text DEFAULT 'native' NOT NULL;--> statement-breakpoint
ALTER TABLE "professional" ADD COLUMN "hours_mode" text DEFAULT 'inherit' NOT NULL;--> statement-breakpoint
ALTER TABLE "barber_agenda_policy" ADD CONSTRAINT "barber_agenda_policy_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_day_override" ADD CONSTRAINT "schedule_day_override_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_day_override" ADD CONSTRAINT "schedule_day_override_organization_id_professional_id_professional_organization_id_id_fk" FOREIGN KEY ("organization_id","professional_id") REFERENCES "public"."professional"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_weekly_interval" ADD CONSTRAINT "schedule_weekly_interval_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_weekly_interval" ADD CONSTRAINT "schedule_weekly_interval_organization_id_professional_id_professional_organization_id_id_fk" FOREIGN KEY ("organization_id","professional_id") REFERENCES "public"."professional"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_override_shop_uq" ON "schedule_day_override" USING btree ("organization_id","day") WHERE "schedule_day_override"."scope" = 'shop';--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_override_pro_uq" ON "schedule_day_override" USING btree ("organization_id","professional_id","day") WHERE "schedule_day_override"."scope" = 'professional';--> statement-breakpoint
CREATE INDEX "schedule_weekly_scope_idx" ON "schedule_weekly_interval" USING btree ("organization_id","scope","professional_id","weekday");--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_professional_tenant_fk" FOREIGN KEY ("organization_id","professional_id") REFERENCES "public"."professional"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_service_tenant_fk" FOREIGN KEY ("organization_id","service_id") REFERENCES "public"."service"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_org_professional_when_idx" ON "booking" USING btree ("organization_id","professional_id","scheduled_at");--> statement-breakpoint
CREATE UNIQUE INDEX "booking_org_active_slot_uq" ON "booking" USING btree ("organization_id","scheduled_at") WHERE "booking"."status" in ('agendada','realizada') and "booking"."is_test" = false and "booking"."agenda_version" = 1;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_agenda_version_ck" CHECK ("booking"."agenda_version" in (1,2) and "booking"."version" > 0);--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v2_interval_ck" CHECK ("booking"."agenda_version" = 1 or ("booking"."professional_id" is not null and "booking"."ends_at_utc" is not null and "booking"."occupied_until_utc" is not null and isfinite("booking"."scheduled_at") and isfinite("booking"."ends_at_utc") and isfinite("booking"."occupied_until_utc") and "booking"."duration_minutes" between 5 and 600 and "booking"."buffer_after_minutes" between 0 and 120 and "booking"."ends_at_utc" = "booking"."scheduled_at" + "booking"."duration_minutes" * interval '1 minute' and "booking"."occupied_until_utc" = "booking"."ends_at_utc" + "booking"."buffer_after_minutes" * interval '1 minute'));--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v2_values_ck" CHECK ("booking"."agenda_version" = 1 or ("booking"."kind" in ('session','block') and "booking"."status" in ('agendada','realizada','no_show','cancelada') and "booking"."source" in ('manual','ai') and "booking"."origin" in ('native','legacy_import')));--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v2_snapshot_ck" CHECK ("booking"."agenda_version" = 1 or ("booking"."kind" = 'block' and "booking"."service_id" is null and "booking"."price_amount_snapshot" is null and "booking"."currency_snapshot" is null and "booking"."counts_as_haircut_snapshot" is null) or ("booking"."kind" = 'session' and ("booking"."origin" = 'legacy_import' or ("booking"."contact_id" is not null and "booking"."service_id" is not null and length(btrim("booking"."professional_name_snapshot")) > 0 and "booking"."professional_name_snapshot" is not null and length(btrim("booking"."service_name_snapshot")) > 0 and "booking"."service_name_snapshot" is not null and "booking"."price_amount_snapshot" is not null and "booking"."price_amount_snapshot" between 0 and 99999999999999 and "booking"."price_amount_snapshot" = trunc("booking"."price_amount_snapshot") and "booking"."currency_snapshot" is not null and "booking"."currency_snapshot" = 'PYG' and "booking"."counts_as_haircut_snapshot" is not null))));--> statement-breakpoint
ALTER TABLE "professional" ADD CONSTRAINT "professional_hours_mode_ck" CHECK ("professional"."hours_mode" in ('inherit','custom'));--> statement-breakpoint
-- Extensión incluida en PostgreSQL 16. El migrador opera en transacción.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE booking ADD CONSTRAINT booking_v2_no_overlap EXCLUDE USING gist
(organization_id WITH =, professional_id WITH =, tsrange(scheduled_at,occupied_until_utc,'[)') WITH &&)
WHERE (agenda_version=2 AND is_test=false AND status IN ('agendada','realizada'));
--> statement-breakpoint
-- No activar instalaciones legacy: incluso registros históricos exigen revisión.
INSERT INTO barber_agenda_policy(organization_id,mode)
SELECT o.id, CASE WHEN EXISTS(SELECT 1 FROM booking b WHERE b.organization_id=o.id) THEN 'legacy' ELSE 'transition' END
FROM organization o;
--> statement-breakpoint
CREATE FUNCTION barber_booking_mode_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER barber_booking_mode_guard BEFORE INSERT OR UPDATE ON booking FOR EACH ROW EXECUTE FUNCTION barber_booking_mode_guard();
