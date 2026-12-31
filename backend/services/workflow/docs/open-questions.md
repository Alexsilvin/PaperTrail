# M2 Workflow Engine — Open Questions

PaperTrail · Module M2 · Ref: Implementation Brief Section 7

These items are known unknowns. They do not block implementation — work proceeds with the placeholder values noted. Each item must be resolved before the service goes to production.

---

## OI-1 — SLA hours per office are placeholders

**Status:** Unresolved
**Ref:** SRS open issue OI-3

The SLA hours in the reference recipes (e.g. `slaHours: 48` for civil registry tasks, `slaHours: 72` for commerce/tax/insurance, `slaHours: 96` for council) are placeholder values. Each participating office must confirm their actual SLA commitments.

**Impact:** SLA warning and escalation thresholds will fire at incorrect times until real values are confirmed.

**Action:** Each office owner to confirm SLA hours. Update the recipe file with a new version when confirmed. No code change required.

---

## OI-2 — Physical ID card printing and pickup are out of scope

**Status:** Resolved (excluded)
**Ref:** Implementation Brief Section 5.3

The national ID card recipe covers the digital card only: document review, biometric capture, supervisor approval, and digital issuance. The physical printing process and card pickup logistics are outside the SRS scope and are not implemented.

**Impact:** None for this implementation. A future physical fulfilment module would consume the `document.signed` event and trigger printing.

---

## OI-3 — Event names need agreement with M1, M3, M4, M5 owners

**Status:** Unresolved

The event names in `contracts/events/` are proposals from the M2 team. They must be agreed with:

| Module | Events to agree |
|---|---|
| M1 | `application.submitted`, `application.information_provided` |
| M3 | `exchange.fetch_requested`, `exchange.data_fetched`, `exchange.data_fetch_failed` |
| M4 | `document.issue_requested`, `document.signed` |
| M5 | `payment.fee_check_requested`, `payment.confirmed`, `appointment.required`, `appointment.attended` |

**Impact:** If names change, update the JSON Schema files in `contracts/events/` and the consumer/emitter code. The outbox and consumer logic does not care about naming — only the type string in the envelope changes.

**Action:** Schedule a cross-module naming session. Until then, M2 uses the names as written.

---

## OI-4 — Data fields available to decision rules depend on M1 and M3

**Status:** Unresolved

Decision step rules evaluate a dotted field path (e.g. `applicationType`) against application data. The full set of fields that M1 puts on the application object, and the fields that M3 returns from data fetches, is not yet defined.

**Impact:** Decision rules in recipes must use field names that actually exist at runtime. Until M1 and M3 define their data shapes, recipe authors must use fixture data for testing.

**Action:** M1 and M3 to publish their data schemas. Decision rule field paths in recipes must be validated against those schemas before publishing to production. For now, field paths are configurable and tested with fixtures only.
