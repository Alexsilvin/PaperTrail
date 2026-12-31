# M2 Workflow Engine — Accepted Decisions

PaperTrail · Module M2 · Ref: Implementation Brief Section 3.5

These decisions have been accepted by the team. They are not open for re-discussion unless a specific conflict with the SRS is identified — in which case, stop and raise it rather than guessing.

---

## Decision 1 — Join waits for all branches

The join step waits for every incoming branch token to arrive before making a decision. There is no early-exit on first rejection. A rejection on one branch does not stop the other branches; they continue running and must each reach the join before the outcome is evaluated.

**Consequence:** If four branches are in parallel and one rejects, the other three continue to their natural conclusions before the join resolves to `onAnyRejected`.

---

## Decision 2 — Information request on one branch pauses the application, not the other branches

When an officer on one branch requests information from the citizen, that task's SLA is paused and the application status moves to `Awaiting information`. The other branches are not paused; they continue running independently.

**Consequence:** It is possible for other branches to complete (approve or reject) while one branch is in `awaiting_information`. The join still waits for the paused branch before deciding.

---

## Decision 3 — Decision rules are field, operator, value only

Decision step rules are limited to a single field (dotted path), one operator from `{ eq, neq, gt, gte, lt, lte, in }`, and a scalar or array value. No scripting, no computed expressions, no multi-condition logic.

**Consequence:** Complex routing logic must be broken into chained decision steps, or moved to an `auto` step with a `rule_check` action.

---

## Decision 4 — ETA estimation belongs to M6, not M2

M2 does not calculate or expose estimated completion times. M2 records all relevant timestamps (task created, claimed, completed, SLA milestones, step durations). M6 uses those timestamps to produce ETA estimates and bottleneck reports.

**Consequence:** M2 API responses include timestamps but not ETA fields.

---

## Decision 5 — BR-5 correction path is postponed

BR-5 (the correction/appeal path after a rejection) is acknowledged but not implemented in this iteration. The data model must leave room for it: `workflow_instance` and `task` must not make correction impossible to add later (e.g. no hard deletes, outcomes stored separately in `task_decision`).

**Consequence:** Rejected instances are terminal in this version. A future version may add a `correction` state and re-entry path.

---

## Decision 6 — Appointment step and requiresPresence are limited to services that need a visit

The `appointment` step kind and the `requiresPresence` recipe flag exist in the engine and schema but are only used by services that genuinely require a physical visit (e.g. the national ID card for biometric capture). The birth certificate and business registration recipes do not use them.

**Consequence:** The appointment integration with M5 must be implemented and tested, but the two primary reference journeys do not exercise it. The national ID card recipe covers it.
