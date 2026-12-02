-- @contract: additive
-- Projects: one portal serving several apps. A project groups boards,
-- roadmaps and help center collections; everything stays in the default
-- project (project_id NULL) until the multipleProjects flag is turned on.
CREATE TABLE IF NOT EXISTS "projects" (
  "id" uuid PRIMARY KEY NOT NULL,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "segment_id" uuid REFERENCES "segments"("id") ON DELETE SET NULL,
  "position" integer DEFAULT 0 NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "projects_slug_unique" ON "projects" ("slug") WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS "projects_position_idx" ON "projects" ("position");
CREATE INDEX IF NOT EXISTS "projects_deleted_at_idx" ON "projects" ("deleted_at");

ALTER TABLE "boards" ADD COLUMN IF NOT EXISTS "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL;
ALTER TABLE "roadmaps" ADD COLUMN IF NOT EXISTS "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL;
ALTER TABLE "kb_categories" ADD COLUMN IF NOT EXISTS "project_id" uuid REFERENCES "projects"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "boards_project_id_idx" ON "boards" ("project_id");
CREATE INDEX IF NOT EXISTS "roadmaps_project_id_idx" ON "roadmaps" ("project_id");
CREATE INDEX IF NOT EXISTS "kb_categories_project_id_idx" ON "kb_categories" ("project_id");
