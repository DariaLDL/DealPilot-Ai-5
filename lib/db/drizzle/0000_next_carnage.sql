CREATE TABLE "dealpilot_company_profiles" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"company_name" text NOT NULL,
	"industry" text NOT NULL,
	"home_region" text NOT NULL,
	"products_services" text DEFAULT '' NOT NULL,
	"keywords" text DEFAULT '' NOT NULL,
	"target_regions" text[] DEFAULT '{}' NOT NULL,
	"min_budget_rub" bigint DEFAULT 0 NOT NULL,
	"max_budget_rub" bigint DEFAULT 0 NOT NULL,
	"exclusion_keywords" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_opportunity_states" (
	"workspace_id" uuid NOT NULL,
	"opportunity_id" text NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'Новая' NOT NULL,
	"favorite_priority" text DEFAULT 'Средний' NOT NULL,
	"favorite_comment" text DEFAULT '' NOT NULL,
	"favorite_work_status" text DEFAULT 'Изучаю' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dealpilot_opportunity_states_workspace_id_opportunity_id_pk" PRIMARY KEY("workspace_id","opportunity_id")
);
--> statement-breakpoint
CREATE TABLE "dealpilot_imported_procurements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"buyer" text NOT NULL,
	"region" text NOT NULL,
	"price" numeric(18, 2),
	"currency" text DEFAULT 'RUB' NOT NULL,
	"received_at" timestamp with time zone,
	"publication_date" date,
	"platform" text DEFAULT '' NOT NULL,
	"deadline" date NOT NULL,
	"procurement_number" text NOT NULL,
	"source_url" text NOT NULL,
	"source_key" text NOT NULL,
	"description" text NOT NULL,
	"industry" text NOT NULL,
	"is_test" boolean DEFAULT false NOT NULL,
	"favorite" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'Новая' NOT NULL,
	"favorite_priority" text DEFAULT 'Средний' NOT NULL,
	"favorite_comment" text DEFAULT '' NOT NULL,
	"favorite_work_status" text DEFAULT 'Изучаю' NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_procurement_import_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"file_name" text NOT NULL,
	"is_test" boolean NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"report" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_opportunity_economics" (
	"workspace_id" uuid NOT NULL,
	"opportunity_id" text NOT NULL,
	"initial_price" numeric(15, 2),
	"planned_discount_percent" numeric(5, 2) DEFAULT 0 NOT NULL,
	"product_cost" numeric(15, 2),
	"logistics" numeric(15, 2),
	"installation" numeric(15, 2),
	"bank_guarantee" numeric(15, 2),
	"other_costs" numeric(15, 2),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dealpilot_opportunity_economics_workspace_id_opportunity_id_pk" PRIMARY KEY("workspace_id","opportunity_id")
);
--> statement-breakpoint
CREATE TABLE "dealpilot_economics_scenarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"opportunity_id" text NOT NULL,
	"discount_percent" numeric(5, 2) NOT NULL,
	"minimum_sales_margin_percent" numeric(5, 2),
	"initial_price" numeric(15, 2) NOT NULL,
	"product_cost" numeric(15, 2) NOT NULL,
	"logistics" numeric(15, 2) NOT NULL,
	"installation" numeric(15, 2) NOT NULL,
	"bank_guarantee" numeric(15, 2) NOT NULL,
	"other_costs" numeric(15, 2) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_opportunity_risk_checklists" (
	"workspace_id" uuid NOT NULL,
	"opportunity_id" text NOT NULL,
	"checked_item_ids" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dealpilot_opportunity_risk_checklists_workspace_id_opportunity_id_pk" PRIMARY KEY("workspace_id","opportunity_id")
);
--> statement-breakpoint
CREATE TABLE "dealpilot_financial_assessments" (
	"workspace_id" uuid NOT NULL,
	"opportunity_id" text NOT NULL,
	"scenario_type" text NOT NULL,
	"planned_price" numeric(15, 2),
	"execution_cost" numeric(15, 2),
	"logistics" numeric(15, 2),
	"other_costs" numeric(15, 2),
	"bid_security" numeric(15, 2),
	"contract_security" numeric(15, 2),
	"bank_guarantee_cost" numeric(15, 2),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dealpilot_financial_assessments_workspace_id_opportunity_id_scenario_type_pk" PRIMARY KEY("workspace_id","opportunity_id","scenario_type")
);
--> statement-breakpoint
CREATE TABLE "dealpilot_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"organization" text NOT NULL,
	"link" text DEFAULT '' NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text DEFAULT 'Найдено' NOT NULL,
	"sent_date" date,
	"last_contact_date" date,
	"deadline_date" date,
	"next_action_text" text DEFAULT '' NOT NULL,
	"next_action_date" date,
	"reminder_snoozed_until" date,
	"reminder_completed_date" date,
	"order_amount" numeric(14, 2),
	"paid_amount" numeric(14, 2),
	"response_date" date,
	"response_result" text,
	"completion_date" date,
	"comment" text DEFAULT '' NOT NULL,
	"procurement_number" text,
	"procurement_amount" numeric(14, 2),
	"procurement_currency" text,
	"procurement_deadline" date,
	"linked_procurement_source" text,
	"linked_procurement_id" text,
	"preparation_checklist" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"participation_decision" text,
	"participation_reason" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_supplier_comparison_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_supplier_comparison_suppliers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"contact_name" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"website" text DEFAULT '' NOT NULL,
	"unit_price" numeric(14, 2),
	"minimum_order_quantity" integer,
	"delivery_cost" numeric(14, 2),
	"delivery_days" integer,
	"payment_type" text DEFAULT 'custom' NOT NULL,
	"payment_terms" text DEFAULT '' NOT NULL,
	"comments" text DEFAULT '' NOT NULL,
	"risks" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_calendar_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"due_date" date NOT NULL,
	"task_type" text DEFAULT 'personal' NOT NULL,
	"client_name" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Запланировано' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_client_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"type" text NOT NULL,
	"content" text NOT NULL,
	"from_stage" text,
	"to_stage" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_client_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"activity_id" uuid,
	"name" text NOT NULL,
	"object_path" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" numeric(14, 0) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"contact" text DEFAULT '' NOT NULL,
	"telegram" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"service" text DEFAULT '' NOT NULL,
	"budget" numeric(14, 2),
	"inquiry_date" date DEFAULT CURRENT_DATE NOT NULL,
	"stage" text DEFAULT 'Новый' NOT NULL,
	"last_contact_date" date,
	"next_contact_date" date,
	"reminder_snoozed_until" date,
	"reminder_completed_date" date,
	"linked_application_id" uuid,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_finance_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"entry_date" date,
	"description" text DEFAULT '' NOT NULL,
	"origin" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_finance_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"target_amount" numeric(14, 2) NOT NULL,
	"period" text DEFAULT 'month' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_finance_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"client_id" uuid,
	"application_id" uuid,
	"contract_amount" numeric(14, 2),
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_account_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dealpilot_accounts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password" text NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "dealpilot_accounts_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "dealpilot_supplier_comparison_suppliers" ADD CONSTRAINT "dealpilot_supplier_comparison_suppliers_project_id_dealpilot_supplier_comparison_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."dealpilot_supplier_comparison_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dealpilot_client_activities" ADD CONSTRAINT "dealpilot_client_activities_client_id_dealpilot_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."dealpilot_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dealpilot_client_attachments" ADD CONSTRAINT "dealpilot_client_attachments_client_id_dealpilot_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."dealpilot_clients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dealpilot_client_attachments" ADD CONSTRAINT "dealpilot_client_attachments_activity_id_dealpilot_client_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."dealpilot_client_activities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dealpilot_clients" ADD CONSTRAINT "dealpilot_clients_linked_application_id_dealpilot_applications_id_fk" FOREIGN KEY ("linked_application_id") REFERENCES "public"."dealpilot_applications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dealpilot_finance_entries" ADD CONSTRAINT "dealpilot_finance_entries_project_id_dealpilot_finance_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."dealpilot_finance_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dealpilot_finance_projects" ADD CONSTRAINT "dealpilot_finance_projects_client_id_dealpilot_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."dealpilot_clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dealpilot_finance_projects" ADD CONSTRAINT "dealpilot_finance_projects_application_id_dealpilot_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."dealpilot_applications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dealpilot_account_sessions" ADD CONSTRAINT "dealpilot_account_sessions_account_id_dealpilot_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."dealpilot_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dealpilot_imported_source_number_unique" ON "dealpilot_imported_procurements" USING btree ("workspace_id","source_key","procurement_number");--> statement-breakpoint
CREATE UNIQUE INDEX "dealpilot_applications_procurement_link_unique" ON "dealpilot_applications" USING btree ("workspace_id","linked_procurement_source","linked_procurement_id") WHERE "dealpilot_applications"."linked_procurement_source" IS NOT NULL AND "dealpilot_applications"."linked_procurement_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dealpilot_calendar_tasks_workspace_due_date_idx" ON "dealpilot_calendar_tasks" USING btree ("workspace_id","due_date");--> statement-breakpoint
CREATE INDEX "dealpilot_client_activities_workspace_client_idx" ON "dealpilot_client_activities" USING btree ("workspace_id","client_id","created_at");--> statement-breakpoint
CREATE INDEX "dealpilot_client_attachments_workspace_client_idx" ON "dealpilot_client_attachments" USING btree ("workspace_id","client_id");--> statement-breakpoint
CREATE INDEX "dealpilot_clients_workspace_stage_idx" ON "dealpilot_clients" USING btree ("workspace_id","stage");--> statement-breakpoint
CREATE INDEX "dealpilot_clients_workspace_contact_idx" ON "dealpilot_clients" USING btree ("workspace_id","next_contact_date");--> statement-breakpoint
CREATE INDEX "dealpilot_finance_entries_workspace_project_date_idx" ON "dealpilot_finance_entries" USING btree ("workspace_id","project_id","entry_date");--> statement-breakpoint
CREATE UNIQUE INDEX "dealpilot_finance_goals_workspace_unique" ON "dealpilot_finance_goals" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "dealpilot_finance_projects_workspace_idx" ON "dealpilot_finance_projects" USING btree ("workspace_id","updated_at");--> statement-breakpoint
CREATE INDEX "dealpilot_finance_projects_client_idx" ON "dealpilot_finance_projects" USING btree ("workspace_id","client_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dealpilot_finance_projects_application_unique" ON "dealpilot_finance_projects" USING btree ("workspace_id","application_id");--> statement-breakpoint
CREATE INDEX "account_sessions_expiry_idx" ON "dealpilot_account_sessions" USING btree ("expires_at");