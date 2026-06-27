-- Add predecessors column to project_tasks table for Task Dependencies Engine
ALTER TABLE project_tasks 
ADD COLUMN IF NOT EXISTS predecessors jsonb DEFAULT '[]'::jsonb;

-- Comment on column
COMMENT ON COLUMN project_tasks.predecessors IS 'Array of predecessor task IDs that must complete before this task can start. Stored as JSON array of UUIDs.';
