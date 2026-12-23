CREATE TABLE "barber_confirmation_policy" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"hours_before" integer DEFAULT 24 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "confirmation_policy_hours_ck" CHECK ("barber_confirmation_policy"."hours_before" in (2, 24, 48))
);
--> statement-breakpoint
CREATE TABLE "barber_confirmation_request" (
	"organization_id" text NOT NULL,
	"booking_id" text NOT NULL,
	"scheduled_at" timestamp NOT NULL,
	"status" text DEFAULT 'claimed' NOT NULL,
	"message_id" text,
	"error" text,
	"response" text,
	"requested_at" timestamp DEFAULT now() NOT NULL,
	"responded_at" timestamp,
	CONSTRAINT "barber_confirmation_request_organization_id_booking_id_scheduled_at_pk" PRIMARY KEY("organization_id","booking_id","scheduled_at"),
	CONSTRAINT "confirmation_request_values_ck" CHECK ("barber_confirmation_request"."status" in ('claimed','sent','failed') and ("barber_confirmation_request"."response" is null or "barber_confirmation_request"."response" in ('confirmo','cambiar')) and (("barber_confirmation_request"."response" is null) = ("barber_confirmation_request"."responded_at" is null)))
);
--> statement-breakpoint
ALTER TABLE "barber_confirmation_policy" ADD CONSTRAINT "barber_confirmation_policy_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_confirmation_policy" ADD CONSTRAINT "barber_confirmation_policy_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_confirmation_request" ADD CONSTRAINT "barber_confirmation_request_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_confirmation_request" ADD CONSTRAINT "confirmation_request_booking_fk" FOREIGN KEY ("organization_id","booking_id") REFERENCES "public"."booking"("organization_id","id") ON DELETE cascade ON UPDATE no action;