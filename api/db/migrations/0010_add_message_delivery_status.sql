CREATE TYPE "public"."message_status" AS ENUM('pending', 'sent', 'delivered', 'read', 'failed', 'unconfirmed');--> statement-breakpoint
ALTER TABLE "messages" ALTER COLUMN "external_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "status" "message_status";--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "error_code" text;