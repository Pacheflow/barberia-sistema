CREATE TABLE "professional" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "professional_name_ck" CHECK (length(btrim("professional"."name")) between 1 and 120 and "professional"."name" = btrim("professional"."name")),
	CONSTRAINT "professional_version_ck" CHECK ("professional"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "professional_service" (
	"organization_id" text NOT NULL,
	"professional_id" text NOT NULL,
	"service_id" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "professional_service_organization_id_professional_id_service_id_pk" PRIMARY KEY("organization_id","professional_id","service_id")
);
--> statement-breakpoint
CREATE TABLE "service" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price_amount" numeric NOT NULL,
	"currency" text DEFAULT 'PYG' NOT NULL,
	"duration_minutes" integer NOT NULL,
	"buffer_after_minutes" integer DEFAULT 0 NOT NULL,
	"counts_as_haircut" boolean NOT NULL,
	"is_complimentary" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "service_name_ck" CHECK (length(btrim("service"."name")) between 1 and 120 and "service"."name" = btrim("service"."name")),
	CONSTRAINT "service_description_ck" CHECK ("service"."description" is null or length("service"."description") <= 500),
	CONSTRAINT "service_price_ck" CHECK ("service"."price_amount" >= 0 and "service"."price_amount" <= 99999999999999 and "service"."price_amount" = trunc("service"."price_amount")),
	CONSTRAINT "service_currency_ck" CHECK ("service"."currency" = 'PYG'),
	CONSTRAINT "service_complimentary_ck" CHECK (("service"."price_amount" = 0) = "service"."is_complimentary"),
	CONSTRAINT "service_duration_ck" CHECK ("service"."duration_minutes" between 5 and 600),
	CONSTRAINT "service_buffer_ck" CHECK ("service"."buffer_after_minutes" between 0 and 120),
	CONSTRAINT "service_version_ck" CHECK ("service"."version" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "professional_org_id_uq" ON "professional" USING btree ("organization_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "service_org_id_uq" ON "service" USING btree ("organization_id","id");--> statement-breakpoint
ALTER TABLE "professional" ADD CONSTRAINT "professional_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_service" ADD CONSTRAINT "professional_service_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_service" ADD CONSTRAINT "professional_service_organization_id_professional_id_professional_organization_id_id_fk" FOREIGN KEY ("organization_id","professional_id") REFERENCES "public"."professional"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "professional_service" ADD CONSTRAINT "professional_service_organization_id_service_id_service_organization_id_id_fk" FOREIGN KEY ("organization_id","service_id") REFERENCES "public"."service"("organization_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service" ADD CONSTRAINT "service_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "professional_org_name_uq" ON "professional" USING btree ("organization_id",lower("name"));--> statement-breakpoint
CREATE INDEX "professional_service_org_service_idx" ON "professional_service" USING btree ("organization_id","service_id","professional_id");--> statement-breakpoint
CREATE UNIQUE INDEX "service_org_name_uq" ON "service" USING btree ("organization_id",lower("name"));