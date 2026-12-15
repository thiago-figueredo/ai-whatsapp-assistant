CREATE TYPE "public"."message_sender" AS ENUM('customer', 'bot', 'team');--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"sender" "message_sender" NOT NULL,
	"from_phone" text,
	"to_phone" text,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "messages_conversation_id_external_id_unique" UNIQUE("conversation_id","external_id")
);
--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE TRIGGER messages_set_updated_at BEFORE UPDATE ON "messages" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
