/**
 * Seed script: inserts the birth certificate recipe as a draft, then publishes it.
 * Usage: DATABASE_URL=postgres://user:pass@host:5432/workflow_db node db/seed.js
 * DATABASE_URL will be provided by the database team member.
 */

import pg from 'pg';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const { Pool } = pg;
const __dirname = dirname(fileURLToPath(import.meta.url));

if (!process.env.DATABASE_URL) {
  console.error('ERROR: DATABASE_URL is not set. Ask the database team member for the .env file.');
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function seed() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const recipePath = join(__dirname, '../flow/birth-certificate.v1.json');
    const recipe = JSON.parse(readFileSync(recipePath, 'utf8'));

    // 1. Insert as draft (skip if already exists)
    const insertResult = await client.query(
      `INSERT INTO service_definition (service_key, name, version, status, sla_days, definition)
       VALUES ($1, $2, $3, 'draft', $4, $5)
       ON CONFLICT (service_key, version) DO NOTHING
       RETURNING id`,
      [recipe.id, recipe.name, recipe.version, recipe.slaDays, JSON.stringify(recipe)]
    );

    let defId;
    if (insertResult.rows.length === 0) {
      const existing = await client.query(
        'SELECT id, status FROM service_definition WHERE service_key = $1 AND version = $2',
        [recipe.id, recipe.version]
      );
      defId = existing.rows[0].id;
      console.log(`Recipe already exists (id: ${defId}), skipping insert.`);
    } else {
      defId = insertResult.rows[0].id;
      console.log(`Inserted draft recipe (id: ${defId})`);
    }

    // 2. Insert workflow_step rows for each step
    for (const step of recipe.steps) {
      await client.query(
        `INSERT INTO workflow_step (definition_id, step_key, kind, role, sla_hours, config)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (definition_id, step_key) DO NOTHING`,
        [
          defId,
          step.id,
          step.kind,
          step.role ?? null,
          step.slaHours ?? null,
          JSON.stringify(step.config ?? {})
        ]
      );
    }
    console.log(`Inserted ${recipe.steps.length} workflow steps`);

    // 3. Publish the definition
    await client.query(
      `UPDATE service_definition
       SET status = 'published', published_at = now()
       WHERE id = $1 AND status = 'draft'`,
      [defId]
    );
    console.log('Recipe published.');

    await client.query('COMMIT');
    console.log('Seed complete.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seed failed, rolled back:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();