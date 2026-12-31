# M2 Workflow Engine — Contract

PaperTrail · Module M2 · Ref: SRS v1.0 (17 Nov 2026) + Implementation Brief (29 Dec 2026)

---

## 1. Step kinds

| Kind | Description |
|---|---|
| `start` | Entry point. Every recipe has exactly one. Has a `next` pointer. |
| `end` | Exit point. Has a `result`: `issued` or `rejected`. |
| `task` | A human job assigned to a role queue. |
| `fork` | Splits execution into parallel branches. Each branch gets its own token. |
| `join` | Waits for every incoming branch token to arrive before deciding. |
| `decision` | Evaluates a simple field/operator/value rule and routes to `onTrue` or `onFalse`. |
| `auto` | A robot step. Action is `data_fetch`, `rule_check`, or `fee_check`. |
| `issue_document` | Requests M4 to generate and sign documents. |
| `appointment` | Waits for a physical visit coordinated by M5. |

---

## 2. Recipe format

### Top-level fields

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | Stable identifier, e.g. `svc-birth-certificate` |
| `name` | string | yes | Human-readable name |
| `version` | integer | yes | Increments with each published revision |
| `slaDays` | integer | yes | Overall SLA for the service in calendar days |
| `requiresPresence` | boolean | no | Default `false`. Set `true` when a physical visit is mandatory |
| `steps` | array | yes | Ordered list of step objects |

### Step fields by kind

**All steps:** `id` (string, unique within recipe), `kind`.

**`start`:** `next` (step id).

**`end`:** `result` (`issued` | `rejected`).

**`task`:** `role` (string), `slaHours` (integer), `requiredInputs` (string[]), `outcomes` object with `approved` and `rejected` keys each pointing to a step id.

**`fork`:** `branches` (step id[]), `join` (step id of the matching join).

**`join`:** `onAllApproved` (step id), `onAnyRejected` (step id).

**`decision`:** `rule` object `{ field, op, value }`, `onTrue` (step id), `onFalse` (step id).
- `field`: dotted path into application data, e.g. `applicationType`.
- `op`: one of `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`.

**`auto`:** `action` (`data_fetch` | `rule_check` | `fee_check`), optional `retry` `{ maxAttempts, backoff }`, `config` (object, action-specific), `next` (step id).

**`issue_document`:** `config` object (`template` string or `bundle` boolean + `templates` string[]), `next` (step id).

**`appointment`:** `config` `{ office, purpose, maxWaitDays }`, `onTimeout` (step id), `next` (step id).

### Immutability rule

A published recipe version is immutable. Any change requires a new version file with an incremented `version` number. Never edit a published version.

---

## 3. States

### Application status (driven by M2 within the platform)

| Status | Description |
|---|---|
| `Draft` | M1 owns this state; M2 does not touch it |
| `Submitted` | M1 owns this state; triggers M2 to start an instance |
| `In review` | M2: instance is running |
| `Awaiting information` | M2: at least one task has requested citizen information |
| `Approved` | M2: all branches completed and approved |
| `Issued` | M2: document issued by M4 |
| `Rejected` | M2: at least one branch rejected, or end result is rejected |
| `Withdrawn` | M1 owns this state; M2 cancels the instance |

### Workflow instance states

| State | Description |
|---|---|
| `running` | Instance is actively progressing |
| `awaiting_information` | At least one task is waiting for citizen input |
| `completed` | All steps finished with result `issued` |
| `rejected` | Finished with result `rejected` |
| `cancelled` | Withdrawn by citizen or administrative action |

### Task states

| State | Description |
|---|---|
| `open` | In the role queue, unclaimed |
| `claimed` | Locked to one officer |
| `awaiting_information` | SLA paused, waiting for citizen reply |
| `completed` | Approved by the officer |
| `rejected` | Rejected by the officer |
| `cancelled` | Instance cancelled before task was completed |

Task flags: `warned` (SLA ≥ 80%), `escalated` (SLA ≥ 100%).

### Token states

| State | Description |
|---|---|
| `active` | Token is at a step and progressing |
| `arrived_at_join` | Token reached its join step and is waiting for sibling tokens |
| `done` | Token has completed its path |
| `cancelled` | Instance was cancelled |

---

## 4. Engine rules

1. **Fork:** A fork creates one token per branch. Each token travels independently until it reaches the join step and transitions to `arrived_at_join` with an outcome of `approved` or `rejected`. When no token of that fork remains `active`, the join evaluates: if all tokens are `approved` → follow `onAllApproved`; otherwise → follow `onAnyRejected`. A rejection on one branch never stops other branches early.

2. **Claiming:** Claiming a task locks it to one officer until completed or released. At claim time, BR-4 is enforced: the officer must not be the applicant and must not appear in `officer_declared_relative` for that citizen.

3. **Rejection reason:** Reject requires a non-empty `reason`. Approve follows `outcomes.approved`. Reject follows `outcomes.rejected`.

4. **Request information:** The task transitions to `awaiting_information`, its SLA clock is paused, an `info_deadline` is set, and the instance and application move to `Awaiting information`. Other branches continue running. A citizen reply before the deadline resumes the task and restarts the SLA clock. If the deadline expires, the task is treated as rejected.

   **4a. System rejections:** When the engine rejects a task automatically (info deadline expired, appointment timeout, payment timeout), no officer made the decision. The `task.rejected` event must carry `decidedBySystem: true` instead of `decidedBy`. The `reason` field is still required and is set by the engine (e.g. `"Information deadline expired"`, `"Payment not received within timeout"`).

5. **SLA clock:** Three fields: `sla_allowed_sec`, `sla_consumed_sec`, `sla_running_since`. Pausing accumulates elapsed time into `sla_consumed_sec` and clears `sla_running_since`. At 80% consumed, set `warned = true` and emit `task.sla_warning`. At 100%, set `escalated = true`, emit `task.escalated`, and assign a supervisor escalation task.

6. **Auto steps:** Call the target module via an interface. Retry with exponential back-off (attempt 1 → 30 s, 2 → 60 s, 3 → 120 s). After 3 failures, create a manual fallback task and emit `auto_step.failed`. `fee_check` **does not retry** — it emits `payment.fee_check_requested` and the token waits for `payment.confirmed`. Recipes must not set a `retry` block on `fee_check` steps. The token's `wait_deadline` is set to `now + config.paymentTimeoutDays`; if that deadline passes before `payment.confirmed` arrives, the instance is rejected automatically (the engine treats it as a system rejection — see rule 4a).

7. **Decision:** Evaluate `rule.field` (dotted path into application data) against `rule.value` using `rule.op`. Route to `onTrue` or `onFalse`. No scripting.

8. **Appointment:** Emit `appointment.required`. Token waits with `wait_event = appointment.attended` and `wait_deadline = now + maxWaitDays`. On the event, continue to `next`. At the deadline, follow `onTimeout`.

9. **Issue document:** Emit `document.issue_requested`. Token waits for `document.signed`. On receipt, continue.

10. **Outbox:** Every state change writes an event to the `outbox` table in the same database transaction as the change. Delivery is at-least-once. Consumers deduplicate using `processed_event`.

11. **Version pinning:** A running instance keeps the definition version it started on (FR-WF-11).

12. **Optimistic locking:** Instances and tasks carry a `row_version` integer. Every update checks and increments it. A stale update throws `OptimisticLockError`.

---

## 5. Event envelope

Every event emitted by M2 uses this envelope:

```json
{
  "eventId":       "<uuid>",
  "type":          "<event type string>",
  "occurredAt":    "<UTC ISO 8601>",
  "correlationId": "<uuid>",
  "applicationId": "<uuid>",
  "instanceId":    "<uuid>",
  "payload":       {}
}
```

### Events emitted by M2

**Instance lifecycle:**
`instance.started`, `instance.completed`, `instance.rejected`, `instance.cancelled`

**Application status:**
`application.status_changed` — payload: `{ from, to }`

**Task lifecycle:**
`task.created`, `task.claimed`, `task.released`, `task.approved`, `task.rejected`,
`task.info_requested`, `task.info_received`, `task.reassigned`,
`task.sla_warning`, `task.escalated`

**Auto steps:**
`auto_step.failed`, `task.manual_fallback_created`

**Module requests (outbound):**
`exchange.fetch_requested` → M3
`payment.fee_check_requested` → M5
`appointment.required` → M5
`document.issue_requested` → M4

### Events consumed by M2

| Event | Source | Schema |
|---|---|---|
| `application.submitted` | M1 | `contracts/events/application.submitted.json` |
| `application.information_provided` | M1 | `contracts/events/application.information_provided.json` |
| `exchange.data_fetched` | M3 | `contracts/events/exchange.data_fetched.json` |
| `exchange.data_fetch_failed` | M3 | `contracts/events/exchange.data_fetch_failed.json` |
| `payment.confirmed` | M5 | `contracts/events/payment.confirmed.json` |
| `appointment.attended` | M5 | `contracts/events/appointment.attended.json` |
| `document.signed` | M4 | `contracts/events/document.signed.json` |

> **Note:** These event names are proposals. They must be agreed with the owners of M1, M3, M4, and M5 (see `docs/open-questions.md` OI-3). The canonical schema for each event lives in `contracts/events/`.
