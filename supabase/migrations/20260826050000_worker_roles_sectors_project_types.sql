-- Migration: Add sectors and project_types to worker_roles
-- Applied to: Dev (fgiiiaaladescndihyqn) + Production (wsfvkzwkoeernbftbqat)

ALTER TABLE worker_roles
  ADD COLUMN IF NOT EXISTS sectors       text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS project_types text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN worker_roles.sectors IS
  'Sectors the worker has experience in for this role. Valid values: commercial, residential, industrial';

COMMENT ON COLUMN worker_roles.project_types IS
  'Project types the worker has experience in for this role. Valid values: new_construction, renovation, service_repair';
