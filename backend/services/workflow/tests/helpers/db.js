/**
 * Test database helper.
 * Reads DATABASE_URL from the environment (provided by the database team member).
 * Each test file calls setup() before tests and teardown() after.
 */

import pg from 'pg';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.error('ERROR: DATABASE_URL is not set. Tests require a database connection.');
  console.error('Ask the database team member for the .env file and run: source .env');
  process.exit(1);
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });

/**
 * Run the migration SQL to ensure schema exists before tests.
 * Uses IF NOT EXISTS so it is safe to call multiple times.
 */
export async function setup() {
  const { readFileSync } = await import('fs');
  const { fileURLToPath } = await import('url');
  const { dirname, join } = await import('path');
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const sql = readFileSync(join(__dirname, '../../db/migrations/001_init.sql'), 'utf8');
  await pool.query(sql);
}

/**
 * Remove all test data inserted during the test run.
 * Order respects FK constraints.
 */
export async function teardown() {
  await pool.query(`
    DELETE FROM processed_event;
    DELETE FROM outbox;
    DELETE FROM auto_step_run;
    DELETE FROM task_decision;
    DELETE FROM task;
    DELETE FROM workflow_token;
    DELETE FROM workflow_instance;
    DELETE FROM workflow_step;
    DELETE FROM service_definition;
    DELETE FROM officer_delegate;
    DELETE FROM officer_declared_relative;
    DELETE FROM officer_role;
    DELETE FROM officer;
  `);
  await pool.end();
}

/** Insert a minimal valid service_definition row and return its id. */
export async function insertDraftDefinition(client, overrides = {}) {
  const recipe = {
    id: 'svc-test',
    name: 'Test service',
    version: 1,
    slaDays: 5,
    steps: []
  };
  const res = await client.query(
    `INSERT INTO service_definition (service_key, name, version, status, sla_days, definition)
     VALUES ($1, $2, $3, 'draft', $4, $5) RETURNING id`,
    [
      overrides.serviceKey ?? recipe.id,
      overrides.name       ?? recipe.name,
      overrides.version    ?? recipe.version,
      overrides.slaDays    ?? recipe.slaDays,
      JSON.stringify(recipe)
    ]
  );
  return res.rows[0].id;
}

/** Publish a definition (sets status to published). */
export async function publishDefinition(client, defId) {
  await client.query(
    `UPDATE service_definition SET status = 'published', published_at = now() WHERE id = $1`,
    [defId]
  );
}