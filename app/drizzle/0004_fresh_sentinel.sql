CREATE TABLE "community_posts" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" text DEFAULT '' NOT NULL,
	"parent_id" integer,
	"type" text NOT NULL,
	"author" text NOT NULL,
	"role" text DEFAULT 'customer' NOT NULL,
	"rating" integer,
	"body" text NOT NULL,
	"likes" integer DEFAULT 0 NOT NULL,
	"dislikes" integer DEFAULT 0 NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"is_sample" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "community_votes" (
	"post_id" integer NOT NULL,
	"visitor" text NOT NULL,
	"value" integer NOT NULL,
	CONSTRAINT "community_votes_post_id_visitor_pk" PRIMARY KEY("post_id","visitor")
);
