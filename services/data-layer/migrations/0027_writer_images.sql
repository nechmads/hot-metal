-- Whether the writing partner may make images (diagrams, charts, pictures)
-- and put them into this blog's stories, in chats and in Autopilot. On by
-- default; each image counts against the writer's daily image cap.
ALTER TABLE publications ADD COLUMN writer_images_enabled INTEGER NOT NULL DEFAULT 1;
