# PaperTrail MVP User Journeys

## Purpose and scope

This document defines the first demonstrable user journeys for the PaperTrail core app: the citizen portal and wallet, plus the citizen-facing audit view and staff-facing audit analytics.

The first end-to-end citizen journey uses a birth-certificate application because it is the SRS's primary acceptance-test flow. This is a proposed MVP slice, not a restriction on the eventual service catalogue.

During the frontend phase, screens may use mock data. Identity, workflow execution, consent enforcement, document verification, and audit storage remain responsibilities of their respective services and are not represented as implemented backend behavior.

## Actors and entry points

- **Citizen:** uses the citizen portal to find a service, submit and track an application, manage issued documents, and review access to personal data.
- **Auditor:** uses a read-only audit view to search audit records and inspect the integrity status.
- **Office administrator:** uses an office-scoped analytics dashboard to identify slow workflow steps and SLA breaches.

The staff-facing audit dashboard is separate from the citizen portal. Analytics use aggregated or pseudonymised information and do not expose document contents.

## Citizen journeys

### C1. Find and understand a service

1. The citizen opens the service catalogue.
2. The citizen browses or searches services, optionally grouped by life event.
3. The citizen opens a service detail page.
4. The page explains required information and documents, fees, and expected duration.
5. The citizen chooses to start an application or returns to the catalogue.

**Successful outcome:** The citizen understands what is needed before starting.

### C2. Submit a birth-certificate application

1. The citizen selects the birth-certificate service and starts an application.
2. The citizen enters the required application details and adds supporting documents where needed.
3. If office-held data can be used, the portal explains the requested data, source, purpose, and expiry before asking for consent.
4. If the citizen grants consent, eligible fields can be shown as prefilled with their source. If consent is refused, the citizen can provide supporting information for officer review instead.
5. If a fee is required, the citizen is directed to the payment step before submission.
6. The citizen reviews and submits the application.
7. The portal confirms submission and displays a unique tracking number.

**Successful outcome:** The citizen has a submitted application and can find its tracking number.

**Alternative outcomes:** A saved draft can be resumed later; validation errors identify fields to correct; failed payment does not show the application as submitted.

### C3. Track an application

1. The citizen opens their applications and selects an application.
2. The portal shows its current status and a timeline of completed and outstanding steps.
3. Each timeline step identifies the responsible office and its status.
4. If more information is requested, the citizen can see what is needed and the next action.
5. When the status changes, the update appears in the timeline and is communicated through the configured notification channel.

**Successful outcome:** The citizen can tell what has happened, what is pending, and whether they need to act.

### C4. Open and share a wallet document

1. The citizen opens the document wallet and selects an issued document.
2. The portal shows the document's type, issuer, issue date, and verification/revocation status.
3. The citizen chooses to view or share the document.
4. For sharing, the citizen chooses an available method and, when supported, an expiry.
5. The portal confirms the sharing action and explains how to stop or limit access where supported.

**Successful outcome:** The citizen can locate and understand a document without treating an unverified document as valid.

**Boundary:** Signature verification, QR verification, revocation checks, and share-link enforcement are provided by Document Trust, not implemented by the portal frontend alone.

### C5. Review who accessed personal data

1. The citizen opens the personal-data access history.
2. The portal lists each recorded access with the office, role, time, purpose, and legal basis where applicable.
3. The citizen opens an entry to view its available details.
4. The citizen can identify an access they do not recognize and, in a later increment, submit a dispute for auditor review.

**Successful outcome:** The citizen can understand which office accessed their data and why.

**MVP boundary:** Viewing the access history is in scope. Submitting and routing disputes is a subsequent increment unless the backend service is ready.

## Staff journeys

### A1. Auditor reviews the audit trail

1. The auditor opens the read-only audit view.
2. The auditor searches by case, person, officer, office, or time period, subject to authorization.
3. The auditor reviews matching event metadata without editing or deleting entries.
4. The auditor can inspect whether the chain-integrity check has passed.
5. The auditor exports an authorized result set when export is available.

**Successful outcome:** The auditor can investigate a case while audit records remain read-only and tamper-evident.

### A2. Office administrator identifies a bottleneck

1. The office administrator opens the performance dashboard for their office.
2. The administrator selects a service and reporting period.
3. The dashboard shows backlog size, median and 95th-percentile step duration, and SLA breach rate.
4. The dashboard highlights the step and office contributing most to total elapsed time when the data supports that calculation.

**Successful outcome:** The administrator can identify a step to investigate without seeing unnecessary citizen or document details.

## MVP acceptance criteria

- The birth-certificate journey can be demonstrated from service discovery through submitted confirmation using mock data.
- The citizen can view application status and a step-by-step timeline.
- The wallet has populated and empty states, and document details include issuer and status.
- The citizen access-history view shows office, role, time, purpose, and legal-basis fields when available.
- The auditor view is read-only and supports the defined search dimensions in the frontend prototype.
- The office analytics view shows backlog, median and 95th-percentile duration, and SLA breach rate for a selected period.
- Citizen-facing screens and staff-facing analytics are clearly separated.
- Analytics views do not display document contents and use aggregated or pseudonymised data.
- Loading, empty, and error states are defined for data-backed screens.

## Explicitly deferred

- Real sign-in, OTP delivery, and role enforcement.
- Live consent issuance, revocation, and office data exchange.
- Workflow execution, payment processing, and notification delivery.
- Document cryptographic verification and revocation enforcement.
- Audit event ingestion, hash-chain creation/verification, dispute routing, and scheduled reports.
- Predictions, anomaly detection, offline submission, and service types beyond the initial demonstration.

## SRS references

- Citizen use cases: UC-02, UC-03, UC-05, UC-08.
- Staff use cases: UC-18 and UC-20.
- Citizen portal requirements: FR-CP-03 to FR-CP-12.
- Audit requirements: FR-AA-01 to FR-AA-10 and FR-AA-14.
- The source of truth for full requirements remains the [Software Requirements Specification](../PaperTrail%20%E2%80%94%20Software%20Requirements%20Specification.pdf).
