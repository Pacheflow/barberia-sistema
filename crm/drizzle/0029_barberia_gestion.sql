CREATE TABLE "payment_revision" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"payment_id" text NOT NULL,
	"version" integer NOT NULL,
	"action" text NOT NULL,
	"actor_id" text NOT NULL,
	"reason" text NOT NULL,
	"before" jsonb,
	"after" jsonb NOT NULL,
	"recorded_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "payment_revision_values_ck" CHECK ("payment_revision"."version">0 and "payment_revision"."action" in ('create','correct','void','revalidate') and length("payment_revision"."reason") between 1 and 300)
);
--> statement-breakpoint
CREATE TABLE "service_payment" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"booking_id" text NOT NULL,
	"amount" numeric NOT NULL,
	"currency" text DEFAULT 'PYG' NOT NULL,
	"method" text NOT NULL,
	"paid_at" timestamp NOT NULL,
	"status" text DEFAULT 'valid' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"actor_id" text NOT NULL,
	"adjustment_reason" text,
	"correction_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "service_payment_values_ck" CHECK ("service_payment"."amount">0 and "service_payment"."amount"<=99999999999999 and "service_payment"."amount"=trunc("service_payment"."amount") and "service_payment"."currency"='PYG' and "service_payment"."method" in ('cash','transfer','card') and "service_payment"."status" in ('valid','voided') and "service_payment"."version">0 and isfinite("service_payment"."paid_at"))
);
--> statement-breakpoint
ALTER TABLE "booking" DROP CONSTRAINT "booking_v2_interval_ck";--> statement-breakpoint
ALTER TABLE "booking" DROP CONSTRAINT "booking_v2_result_ck";--> statement-breakpoint
ALTER TABLE "booking" DROP CONSTRAINT "booking_v2_snapshot_ck";--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "entry_kind" text DEFAULT 'scheduled' NOT NULL;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "time_basis" text DEFAULT 'estimated' NOT NULL;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "extended_until_utc" timestamp;--> statement-breakpoint
ALTER TABLE "booking" ADD COLUMN "historical_terms_reason" text;--> statement-breakpoint
ALTER TABLE "payment_revision" ADD CONSTRAINT "payment_revision_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "service_payment_org_id_uq" ON "service_payment" USING btree ("organization_id","id");--> statement-breakpoint
ALTER TABLE "payment_revision" ADD CONSTRAINT "revision_payment_tenant_fk" FOREIGN KEY ("organization_id","payment_id") REFERENCES "public"."service_payment"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_payment" ADD CONSTRAINT "service_payment_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_payment" ADD CONSTRAINT "payment_booking_tenant_fk" FOREIGN KEY ("organization_id","booking_id") REFERENCES "public"."booking"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_revision_version_uq" ON "payment_revision" USING btree ("organization_id","payment_id","version");--> statement-breakpoint

CREATE UNIQUE INDEX "service_payment_booking_uq" ON "service_payment" USING btree ("organization_id","booking_id");--> statement-breakpoint
CREATE INDEX "service_payment_effective_idx" ON "service_payment" USING btree ("organization_id","paid_at","id") WHERE "service_payment"."status"='valid';--> statement-breakpoint
CREATE INDEX "booking_completed_idx" ON "booking" USING btree ("organization_id","actual_ended_at","professional_id") WHERE "booking"."kind"='session' and "booking"."status"='realizada' and "booking"."is_test"=false;--> statement-breakpoint
CREATE INDEX "booking_received_idx" ON "booking" USING btree ("organization_id","created_at","creation_channel") WHERE "booking"."kind"='session' and "booking"."entry_kind"='scheduled' and "booking"."is_test"=false;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v4_operation_ck" CHECK ("booking"."agenda_version"=1 or ("booking"."entry_kind" in ('scheduled','walk_in') and "booking"."time_basis" in ('estimated','actual') and ("booking"."entry_kind"<>'walk_in' or ("booking"."kind"='session' and "booking"."creation_channel"='walk_in' and "booking"."status"<>'no_show')) and ("booking"."time_basis"<>'actual' or ("booking"."entry_kind"='walk_in' and "booking"."actual_started_at" is not null and "booking"."actual_ended_at" is not null)) and ("booking"."extended_until_utc" is null or (isfinite("booking"."extended_until_utc") and "booking"."extended_until_utc">="booking"."ends_at_utc" and "booking"."kind"='session')) and ("booking"."completed_recorded_at" is null or (isfinite("booking"."completed_recorded_at") and "booking"."actual_ended_at" is not null and "booking"."completed_recorded_at">="booking"."actual_ended_at"))));--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v2_interval_ck" CHECK ("booking"."agenda_version" = 1 or ("booking"."professional_id" is not null and "booking"."ends_at_utc" is not null and "booking"."occupied_until_utc" is not null and isfinite("booking"."scheduled_at") and isfinite("booking"."ends_at_utc") and isfinite("booking"."occupied_until_utc") and (("booking"."kind" = 'session' and "booking"."duration_minutes" between 5 and 600) or ("booking"."kind" = 'block' and "booking"."duration_minutes" between 1 and 44640)) and "booking"."buffer_after_minutes" between 0 and 120 and (("booking"."time_basis" = 'estimated' and "booking"."ends_at_utc" = "booking"."scheduled_at" + "booking"."duration_minutes" * interval '1 minute') or ("booking"."time_basis" = 'actual' and "booking"."entry_kind" = 'walk_in' and "booking"."actual_started_at" = "booking"."scheduled_at" and "booking"."ends_at_utc" = "booking"."actual_ended_at")) and "booking"."occupied_until_utc" = greatest("booking"."ends_at_utc",coalesce("booking"."actual_ended_at","booking"."ends_at_utc"),coalesce("booking"."extended_until_utc","booking"."ends_at_utc")) + "booking"."buffer_after_minutes" * interval '1 minute'));--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v2_result_ck" CHECK ("booking"."agenda_version"=1 or ("booking"."creation_channel" in ('panel_manual','whatsapp_ai','whatsapp_human','walk_in','legacy_unknown') and ("booking"."kind"<>'block' or ("booking"."actual_started_at" is null and "booking"."actual_ended_at" is null and "booking"."completed_recorded_at" is null and "booking"."status" in ('agendada','cancelada'))) and ("booking"."actual_started_at" is null or (isfinite("booking"."actual_started_at") and "booking"."actual_started_at">="booking"."scheduled_at")) and ("booking"."actual_ended_at" is null or ("booking"."actual_started_at" is not null and isfinite("booking"."actual_ended_at") and "booking"."actual_ended_at">"booking"."actual_started_at")) and ("booking"."origin"<>'native' or "booking"."kind"<>'session' or "booking"."status"<>'realizada' or ("booking"."actual_started_at" is not null and "booking"."actual_ended_at" is not null and "booking"."completed_recorded_at" is not null))));--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_v2_snapshot_ck" CHECK ("booking"."agenda_version" = 1 or ("booking"."kind" = 'block' and "booking"."service_id" is null and "booking"."price_amount_snapshot" is null and "booking"."currency_snapshot" is null and "booking"."counts_as_haircut_snapshot" is null) or ("booking"."kind" = 'session' and ("booking"."origin" = 'legacy_import' or (("booking"."entry_kind" = 'walk_in' or "booking"."contact_id" is not null) and "booking"."service_id" is not null and length(btrim("booking"."professional_name_snapshot")) > 0 and "booking"."professional_name_snapshot" is not null and length(btrim("booking"."service_name_snapshot")) > 0 and "booking"."service_name_snapshot" is not null and "booking"."price_amount_snapshot" is not null and "booking"."price_amount_snapshot" between 0 and 99999999999999 and "booking"."price_amount_snapshot" = trunc("booking"."price_amount_snapshot") and "booking"."currency_snapshot" is not null and "booking"."currency_snapshot" = 'PYG' and "booking"."counts_as_haircut_snapshot" is not null))));
--> statement-breakpoint
-- Extensión de invariantes: no sustituye la exclusión GiST ni los triggers de F3.
CREATE FUNCTION barber_gestion_booking_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.agenda_version<>2 THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND (NEW.entry_kind<>OLD.entry_kind OR NEW.time_basis<>OLD.time_basis) THEN
  RAISE EXCEPTION 'Tipo de atención y base temporal inmutables' USING ERRCODE='23514';
 END IF;
 IF TG_OP='UPDATE' AND OLD.origin='native' AND (NEW.duration_minutes<>OLD.duration_minutes OR NEW.buffer_after_minutes<>OLD.buffer_after_minutes OR NEW.price_amount_snapshot IS DISTINCT FROM OLD.price_amount_snapshot OR NEW.counts_as_haircut_snapshot IS DISTINCT FROM OLD.counts_as_haircut_snapshot OR NEW.service_name_snapshot IS DISTINCT FROM OLD.service_name_snapshot) THEN
  RAISE EXCEPTION 'Condiciones históricas inmutables' USING ERRCODE='23514';
 END IF;
 IF EXISTS(SELECT 1 FROM service_payment p WHERE p.organization_id=NEW.organization_id AND p.booking_id=NEW.id AND p.status='valid' AND (NEW.kind<>'session' OR NEW.status<>'realizada' OR NEW.is_test OR NEW.actual_ended_at IS NULL OR p.paid_at<NEW.actual_ended_at)) THEN
  RAISE EXCEPTION 'Resolver el cobro válido antes de alterar el resultado' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER barber_gestion_booking_guard BEFORE INSERT OR UPDATE ON booking FOR EACH ROW EXECUTE FUNCTION barber_gestion_booking_guard();
--> statement-breakpoint
CREATE FUNCTION barber_payment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE b booking;
BEGIN
 IF coalesce(current_setting('barberia.command_v2',true),'')<>'on' THEN RAISE EXCEPTION 'Usar comandos de cobro' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM organization WHERE id=NEW.organization_id FOR UPDATE;
 SELECT * INTO b FROM booking WHERE organization_id=NEW.organization_id AND id=NEW.booking_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Atención no encontrada' USING ERRCODE='23503'; END IF;
 IF TG_OP='UPDATE' AND (NEW.organization_id<>OLD.organization_id OR NEW.id<>OLD.id OR NEW.booking_id<>OLD.booking_id OR NEW.version<>OLD.version+1) THEN RAISE EXCEPTION 'Identidad/versión del cobro inválida' USING ERRCODE='23514'; END IF;
 IF NEW.status='valid' AND (b.agenda_version<>2 OR b.kind<>'session' OR b.status<>'realizada' OR b.is_test OR b.actual_ended_at IS NULL OR NEW.paid_at<b.actual_ended_at OR b.price_amount_snapshot IS NULL OR b.price_amount_snapshot<=0) THEN
  RAISE EXCEPTION 'Solo cobros válidos de servicios realizados, no test ni cortesías; fecha posterior al fin real' USING ERRCODE='23514';
 END IF;
 IF NEW.status='valid' AND NEW.amount<>b.price_amount_snapshot AND length(btrim(coalesce(NEW.adjustment_reason,'')))=0 THEN RAISE EXCEPTION 'Ajuste requiere motivo' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER barber_payment_guard BEFORE INSERT OR UPDATE ON service_payment FOR EACH ROW EXECUTE FUNCTION barber_payment_guard();
--> statement-breakpoint
CREATE TRIGGER payment_revision_append_only BEFORE UPDATE OR DELETE ON payment_revision FOR EACH ROW EXECUTE FUNCTION barber_history_append_only();
--> statement-breakpoint
CREATE TRIGGER service_payment_no_delete BEFORE DELETE ON service_payment FOR EACH ROW EXECUTE FUNCTION barber_history_append_only();