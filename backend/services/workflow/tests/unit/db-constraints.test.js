/**
 * Step 2 constraint tests.
 *
 * These tests require a running PostgreSQL instance.
 * Set DATABASE_URL in your environment before running:
 *
 *   source .env && node --test tests/unit/db-constraints.test.js
 *
 * Each test proves the database rejects a specific category of bad data.
 * The five cases are:
 *   1. task step with no role
 *   2. task step with no sla_hours
 *   3. task_decision rejection with no reason
 *   4. second task_decision on the same task
 *   5. editing definition or version on a published service_definition
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { pool, setup, teardown, insertDraftDefinition, publishDefinition } from '../helpers/db.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns true if the error is a PostgreSQL constraint violation. */
function isConstraintError(err) {
  // 23000 = integrity constraint, 23514 = check violation, P0001 = raise_exception
  return ['23000','23514','23502','P0001'].includes(err.code);
}

async function withClient(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('ROLLBACK'); // always roll back — tests must not leave data
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch {}
    throw err;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

before(async () => { await setup(); });
after(async ()  => { await teardown(); });

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('DB constraints', () => {

  it('rejects a task step with no role', async () => {
    await withClient(async (client) => {
      const defId = await insertDraftDefinition(client);

      await assert.rejects(
        () => client.query(
          `INSERT INTO workflow_step (definition_id, step_key, kind, role, sla_hours)
           VALUES ($1, 'validate', 'task', NULL, 48)`,
          [defId]
        ),
        (err) => {
          assert.ok(isConstraintError(err),
            `Expected constraint error, got: ${err.code} - ${err.message}`);
          return true;
        }
      );
    });
  });

  it('rejects a task step with no sla_hours', async () => {
    await withClient(async (client) => {
      const defId = await insertDraftDefinition(client);

      await assert.rejects(
        () => client.query(
          `INSERT INTO workflow_step (definition_id, step_key, kind, role, sla_hours)
           VALUES ($1, 'validate', 'task', 'civil_registry_officer', NULL)`,
          [defId]
        ),
        (err) => {
          assert.ok(isConstraintError(err),
            `Expected constraint error, got: ${err.code} - ${err.message}`);
          return true;
        }
      );
    });
  });

  it('rejects a task_decision rejection with no reason', async () => {
    await withClient(async (client) => {
      // Need a full instance + task chain to get a valid task row
      const defId = await insertDraftDefinition(client);

      const stepRes = await client.query(
        `INSERT INTO workflow_step (definition_id, step_key, kind, role, sla_hours)
         VALUES ($1, 'validate', 'task', 'civil_registry_officer', 48) RETURNING id`,
        [defId]
      );
      const stepId = stepRes.rows[0].id;

      const instRes = await client.query(
        `INSERT INTO workflow_instance (application_id, definition_id, applicant_id)
         VALUES (gen_random_uuid(), $1, gen_random_uuid()) RETURNING id`,
        [defId]
      );
      const instanceId = instRes.rows[0].id;

      const tokenRes = await client.query(
        `INSERT INTO workflow_token (instance_id, step_id)
         VALUES ($1, $2) RETURNING id`,
        [instanceId, stepId]
      );
      const tokenId = tokenRes.rows[0].id;

      const taskRes = await client.query(
        `INSERT INTO task
           (instance_id, application_id, step_id, token_id, office_id, role, sla_allowed_sec)
         VALUES ($1, gen_random_uuid(), $2, $3, gen_random_uuid(), 'civil_registry_officer', 172800)
         RETURNING id`,
        [instanceId, stepId, tokenId]
      );
      const taskId = taskRes.rows[0].id;

      const officerRes = await client.query(
        `INSERT INTO officer (id, office_id, name) VALUES (gen_random_uuid(), gen_random_uuid(), 'Test Officer') RETURNING id`
      );
      const officerId = officerRes.rows[0].id;

      await assert.rejects(
        () => client.query(
          `INSERT INTO task_decision (task_id, outcome, reason, decided_by, decided_by_system)
           VALUES ($1, 'rejected', NULL, $2, false)`,
          [taskId, officerId]
        ),
        (err) => {
          assert.ok(isConstraintError(err),
            `Expected constraint error, got: ${err.code} - ${err.message}`);
          return true;
        }
      );
    });
  });

  it('rejects a second task_decision on the same task', async () => {
    await withClient(async (client) => {
      const defId = await insertDraftDefinition(client);

      const stepRes = await client.query(
        `INSERT INTO workflow_step (definition_id, step_key, kind, role, sla_hours)
         VALUES ($1, 'validate2', 'task', 'civil_registry_officer', 48) RETURNING id`,
        [defId]
      );
      const stepId = stepRes.rows[0].id;

      const instRes = await client.query(
        `INSERT INTO workflow_instance (application_id, definition_id, applicant_id)
         VALUES (gen_random_uuid(), $1, gen_random_uuid()) RETURNING id`,
        [defId]
      );
      const instanceId = instRes.rows[0].id;

      const tokenRes = await client.query(
        `INSERT INTO workflow_token (instance_id, step_id) VALUES ($1, $2) RETURNING id`,
        [instanceId, stepId]
      );
      const tokenId = tokenRes.rows[0].id;

      const taskRes = await client.query(
        `INSERT INTO task
           (instance_id, application_id, step_id, token_id, office_id, role, sla_allowed_sec)
         VALUES ($1, gen_random_uuid(), $2, $3, gen_random_uuid(), 'civil_registry_officer', 172800)
         RETURNING id`,
        [instanceId, stepId, tokenId]
      );
      const taskId = taskRes.rows[0].id;

      const officerRes = await client.query(
        `INSERT INTO officer (id, office_id, name) VALUES (gen_random_uuid(), gen_random_uuid(), 'Test Officer 2') RETURNING id`
      );
      const officerId = officerRes.rows[0].id;

      // First decision should succeed
      await client.query(
        `INSERT INTO task_decision (task_id, outcome, decided_by, decided_by_system)
         VALUES ($1, 'approved', $2, false)`,
        [taskId, officerId]
      );

      // Second decision on the same task must be rejected (UNIQUE on task_id)
      await assert.rejects(
        () => client.query(
          `INSERT INTO task_decision (task_id, outcome, decided_by, decided_by_system)
           VALUES ($1, 'approved', $2, false)`,
          [taskId, officerId]
        ),
        (err) => {
          assert.ok(isConstraintError(err),
            `Expected constraint error, got: ${err.code} - ${err.message}`);
          return true;
        }
      );
    });
  });

  it('rejects an edit to definition or version on a published service_definition', async () => {
    await withClient(async (client) => {
      const defId = await insertDraftDefinition(client, { serviceKey: 'svc-immutable-test', version: 99 });
      await publishDefinition(client, defId);

      // Try to change the definition JSON on a published row
      await assert.rejects(
        () => client.query(
          `UPDATE service_definition SET definition = '{"tampered": true}' WHERE id = $1`,
          [defId]
        ),
        (err) => {
          assert.ok(isConstraintError(err),
            `Expected constraint error, got: ${err.code} - ${err.message}`);
          return true;
        }
      );

      // Also try to change the version number
      await assert.rejects(
        () => client.query(
          `UPDATE service_definition SET version = 999 WHERE id = $1`,
          [defId]
        ),
        (err) => {
          assert.ok(isConstraintError(err),
            `Expected constraint error, got: ${err.code} - ${err.message}`);
          return true;
        }
      );
    });
  });

});