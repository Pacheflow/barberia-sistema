CREATE TABLE "barber_cash_close" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"opened_at" timestamp NOT NULL,
	"closed_at" timestamp NOT NULL,
	"opening_amount" numeric NOT NULL,
	"cash_in" numeric NOT NULL,
	"cash_in_count" integer NOT NULL,
	"cash_out" numeric NOT NULL,
	"cash_out_count" integer NOT NULL,
	"expected" numeric NOT NULL,
	"counted" numeric NOT NULL,
	"difference" numeric NOT NULL,
	"reason" text,
	"withdrawn" numeric NOT NULL,
	"remaining" numeric NOT NULL,
	"blind" boolean DEFAULT false NOT NULL,
	"closed_by" text NOT NULL,
	"closed_by_name" text NOT NULL,
	"closed_by_role" text NOT NULL,
	"operation_key" text NOT NULL,
	CONSTRAINT "cash_close_values_ck" CHECK ("barber_cash_close"."closed_at">"barber_cash_close"."opened_at" and "barber_cash_close"."opening_amount">=0 and "barber_cash_close"."cash_in">=0 and "barber_cash_close"."cash_out">=0 and "barber_cash_close"."cash_in_count">=0 and "barber_cash_close"."cash_out_count">=0 and "barber_cash_close"."counted">=0 and "barber_cash_close"."counted"<=99999999999999 and "barber_cash_close"."withdrawn">=0 and "barber_cash_close"."withdrawn"<="barber_cash_close"."counted" and "barber_cash_close"."expected"="barber_cash_close"."opening_amount"+"barber_cash_close"."cash_in"-"barber_cash_close"."cash_out" and "barber_cash_close"."difference"="barber_cash_close"."counted"-"barber_cash_close"."expected" and "barber_cash_close"."remaining"="barber_cash_close"."counted"-"barber_cash_close"."withdrawn" and ("barber_cash_close"."reason" is null or length("barber_cash_close"."reason") between 1 and 300))
);
--> statement-breakpoint
CREATE TABLE "barber_expense" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"amount" numeric NOT NULL,
	"category" text NOT NULL,
	"detail" text,
	"method" text NOT NULL,
	"status" text DEFAULT 'valid' NOT NULL,
	"void_reason" text,
	"voided_at" timestamp,
	"voided_by" text,
	"voided_by_name" text,
	"created_by" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_by_role" text NOT NULL,
	"operation_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "expense_values_ck" CHECK ("barber_expense"."amount">0 and "barber_expense"."amount"<=99999999999999 and "barber_expense"."amount"=trunc("barber_expense"."amount") and "barber_expense"."category" in ('productos','alquiler','servicios','limpieza','sueldos','otros') and "barber_expense"."method" in ('cash','other') and "barber_expense"."status" in ('valid','voided') and ("barber_expense"."detail" is null or length("barber_expense"."detail") between 1 and 120) and (("barber_expense"."status"='voided') = ("barber_expense"."voided_at" is not null)) and ("barber_expense"."status"<>'voided' or length("barber_expense"."void_reason") between 1 and 200))
);
--> statement-breakpoint
ALTER TABLE "barber_cash_close" ADD CONSTRAINT "barber_cash_close_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barber_expense" ADD CONSTRAINT "barber_expense_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_close_opened_uq" ON "barber_cash_close" USING btree ("organization_id","opened_at");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_close_operation_uq" ON "barber_cash_close" USING btree ("organization_id","operation_key");--> statement-breakpoint
CREATE INDEX "cash_close_org_closed_idx" ON "barber_cash_close" USING btree ("organization_id","closed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "expense_operation_uq" ON "barber_expense" USING btree ("organization_id","created_by","operation_key");--> statement-breakpoint
CREATE INDEX "expense_org_created_idx" ON "barber_expense" USING btree ("organization_id","created_at");