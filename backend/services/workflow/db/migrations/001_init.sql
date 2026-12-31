-- M2 Workflow Engine - initial schema
-- PostgreSQL 15+
-- Run: psql $DATABASE_URL -f 001_init.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. SERVICE DEFINITIONS (recipes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS service_definition (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  service_key   text        NOT NULL,
  name          text        NOT NULL,
  version       int         NOT NULL CHECK (version > 0),
  status        text        NOT NULL DEFAULT 'draft'
                            CHECK (status IN ('draft','published','retired')),
  sla_days      int         NOT NULL CHECK (sla_days > 0),
  definition    jsonb       NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  published_at  timestamptz,
  UNIQUE (service_key, version)
);

CREATE TABLE IF NOT EXISTS workflow_step (
  id            uuid  PRIMARY KEY DEFAULT gen_random_uuid(),
  definition_id uuid  NOT NULL REFERENCES service_definition(id),
  step_key      text  NOT NULL,
  kind          text  NOT NULL
                      CHECK (kind IN ('start','end','task','fork','join',
                                      'decision','auto','issue_document',
                                      'appointment')),
  role          text,
  sla_hours     int,
  config        jsonb NOT NULL DEFAULT '{}',
  UNIQUE (definition_id, step_key),
  CHECK (kind <> 'task' OR (role IS NOT NULL AND sla_hours IS NOT NULL))
);

-- -----------------------------------------------------------------------------
-- 2. WORKFLOW INSTANCES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workflow_instance (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid        NOT NULL UNIQUE,
  definition_id  uuid        NOT NULL REFERENCES service_definition(id),
  applicant_id   uuid        NOT NULL,
  state          text        NOT NULL DEFAULT 'running'
                             CHECK (state IN ('running','awaiting_information',
                                              'completed','rejected','cancelled')),
  started_at     timestamptz NOT NULL DEFAULT now(),
  finished_at    timestamptz,
  row_version    int         NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS workflow_token (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_id   uuid        NOT NULL REFERENCES workflow_instance(id),
  step_id       uuid        NOT NULL REFERENCES workflow_step(id),
  fork_step_id  uuid        REFERENCES workflow_step(id),
  status        text        NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active','arrived_at_join',
                                              'done','cancelled')),
  outcome       text        CHECK (outcome IN ('approved','rejected')),
  wait_event    text,
  wait_deadline timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS token_instance_status_idx
  ON workflow_token (instance_id, status);

CREATE INDEX IF NOT EXISTS token_wait_deadline_idx
  ON workflow_token (wait_deadline)
  WHERE wait_deadline IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. OFFICERS (identifiers only; full records belong to identity service)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS officer (
  id        uuid PRIMARY KEY,
  office_id uuid NOT NULL,
  name      text NOT NULL,
  status    text NOT NULL DEFAULT 'active'
            CHECK (status IN ('active','inactive'))
);

CREATE TABLE IF NOT EXISTS officer_role (
  officer_id    uuid    NOT NULL REFERENCES officer(id),
  role          text    NOT NULL,
  is_supervisor boolean NOT NULL DEFAULT false,
  PRIMARY KEY (officer_id, role)
);

-- BR-4: officer must not decide an application where they or a declared
-- relative is the applicant.
CREATE TABLE IF NOT EXISTS officer_declared_relative (
  officer_id uuid NOT NULL REFERENCES officer(id),
  citizen_id uuid NOT NULL,
  PRIMARY KEY (officer_id, citizen_id)
);

-- FR-WF-09: absence cover / delegation
CREATE TABLE IF NOT EXISTS officer_delegate (
  officer_id  uuid        NOT NULL REFERENCES officer(id),
  delegate_id uuid        NOT NULL REFERENCES officer(id),
  valid_from  timestamptz NOT NULL,
  valid_to    timestamptz NOT NULL,
  CHECK (valid_to > valid_from)
);

-- -----------------------------------------------------------------------------
-- 4. TASKS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS task (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_id       uuid        NOT NULL REFERENCES workflow_instance(id),
  application_id    uuid        NOT NULL,
  step_id           uuid        NOT NULL REFERENCES workflow_step(id),
  token_id          uuid        NOT NULL REFERENCES workflow_token(id),
  office_id         uuid        NOT NULL,
  role              text        NOT NULL,
  status            text        NOT NULL DEFAULT 'open'
                                CHECK (status IN ('open','claimed',
                                                  'awaiting_information',
                                                  'completed','rejected',
                                                  'cancelled')),
  claimed_by        uuid        REFERENCES officer(id),
  claimed_at        timestamptz,
  sla_allowed_sec   int         NOT NULL,
  sla_consumed_sec  int         NOT NULL DEFAULT 0,
  sla_running_since timestamptz,
  warned            boolean     NOT NULL DEFAULT false,
  escalated         boolean     NOT NULL DEFAULT false,
  info_deadline     timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  completed_at      timestamptz,
  row_version       int         NOT NULL DEFAULT 0,
  CHECK ((status = 'claimed') = (claimed_by IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS task_queue_idx
  ON task (office_id, role, created_at)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS task_sla_idx
  ON task (sla_running_since)
  WHERE sla_running_since IS NOT NULL;

CREATE INDEX IF NOT EXISTS task_info_idx
  ON task (info_deadline)
  WHERE status = 'awaiting_information';

-- One decision per task. Rejections and info requests require a non-empty reason.
-- decided_by is NULL for system-driven decisions; decided_by_system is true instead.
CREATE TABLE IF NOT EXISTS task_decision (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id           uuid        NOT NULL UNIQUE REFERENCES task(id),
  outcome           text        NOT NULL CHECK (outcome IN ('approved','rejected',
                                                            'info_requested')),
  reason            text,
  decided_by        uuid        REFERENCES officer(id),
  decided_by_system boolean     NOT NULL DEFAULT false,
  decided_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (outcome = 'approved' OR (reason IS NOT NULL AND length(trim(reason)) > 0)),
  CHECK (
    (decided_by IS NOT NULL AND decided_by_system = false) OR
    (decided_by IS NULL     AND decided_by_system = true)
  )
);

-- -----------------------------------------------------------------------------
-- 5. AUTO STEP RUNS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS auto_step_run (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_id   uuid        NOT NULL REFERENCES workflow_instance(id),
  token_id      uuid        NOT NULL REFERENCES workflow_token(id),
  step_id       uuid        NOT NULL REFERENCES workflow_step(id),
  attempt       int         NOT NULL DEFAULT 1,
  status        text        NOT NULL CHECK (status IN ('pending','succeeded','failed')),
  error         text,
  next_retry_at timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auto_step_retry_idx
  ON auto_step_run (next_retry_at)
  WHERE status = 'pending';

-- -----------------------------------------------------------------------------
-- 6. OUTBOX AND DEDUPLICATION
-- -----------------------------------------------------------------------------

-- Every state change writes an event here in the same transaction.
-- The relay publishes to the broker and marks published_at.
CREATE TABLE IF NOT EXISTS outbox (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type     text        NOT NULL,
  correlation_id uuid        NOT NULL,
  payload        jsonb       NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  published_at   timestamptz
);

CREATE INDEX IF NOT EXISTS outbox_unpublished_idx
  ON outbox (created_at)
  WHERE published_at IS NULL;

-- Consumers insert here before processing. Duplicate event_id = already handled.
CREATE TABLE IF NOT EXISTS processed_event (
  event_id     uuid        PRIMARY KEY,
  processed_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 7. IMMUTABILITY TRIGGER (FR-WF-11)
-- Published recipes can never be modified.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION forbid_published_edit() RETURNS trigger AS $$
BEGIN
  IF OLD.status = 'published' AND
     (NEW.definition IS DISTINCT FROM OLD.definition OR
      NEW.version    IS DISTINCT FROM OLD.version) THEN
    RAISE EXCEPTION 'A published service definition cannot be modified';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS service_definition_immutable ON service_definition;

CREATE TRIGGER service_definition_immutable
  BEFORE UPDATE ON service_definition
  FOR EACH ROW EXECUTE FUNCTION forbid_published_edit();
