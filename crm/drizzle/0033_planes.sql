CREATE TABLE "organization_plan" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"plan_id" text NOT NULL,
	"extra_modules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "plan" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"modules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"max_professionals" integer,
	"max_users" integer,
	"ai_messages_per_month" integer,
	"broadcasts_per_month" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization_plan" ADD CONSTRAINT "organization_plan_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_plan" ADD CONSTRAINT "organization_plan_plan_id_plan_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plan"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_plan" ADD CONSTRAINT "organization_plan_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
INSERT INTO "plan" ("id", "name", "position", "modules", "max_professionals", "max_users", "ai_messages_per_month", "broadcasts_per_month") VALUES
  ('basico', 'Básico', 1, '["agenda","reservas_web"]'::jsonb, 3, NULL, 0, 0),
  ('medio', 'Medio', 2, '["agenda","reservas_web","whatsapp_ia","bandeja","confirmacion","finanzas_basicas"]'::jsonb, 6, NULL, 1500, 0),
  ('profesional', 'Profesional', 3, '["agenda","reservas_web","whatsapp_ia","bandeja","confirmacion","finanzas_basicas","recordatorios","lista_espera"]'::jsonb, 10, NULL, 3000, 0),
  ('premium', 'Premium', 4, '["agenda","reservas_web","whatsapp_ia","bandeja","confirmacion","finanzas_basicas","recordatorios","lista_espera","recuperar_inactivos","avisos_masivos","finanzas_avanzadas","sucursales"]'::jsonb, 15, NULL, 5000, 4)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
-- Los negocios que ya existen reciben el plan mayor: no desaparece nada de lo que ya usan.
INSERT INTO "organization_plan" ("organization_id", "plan_id")
SELECT "id", 'premium' FROM "organization"
ON CONFLICT ("organization_id") DO NOTHING;
