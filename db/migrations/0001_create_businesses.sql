CREATE TABLE "businesses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"summary" text NOT NULL,
	"services" text[] NOT NULL,
	"assistant" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
