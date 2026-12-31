import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { newDb } from "pg-mem";
import { buildApp } from "./server.js";
import { createToken, hashPassword } from "./security.js";

async function createTestPool() {
  const database = newDb();
  const migration = await readFile(new URL("../migrations/001_initial.sql", import.meta.url), "utf8");
  database.public.none(migration);
  database.public.none(
    `INSERT INTO offices (code, name, service_code, region, municipality) VALUES
      ('identity-littoral', 'Littoral Identity Office', 'national_id', 'Littoral', 'Douala'),
      ('identity-northwest', 'North-West Identity Office', 'national_id', 'North-West', 'Bamenda')`
  );
  const { Pool } = database.adapters.createPg();
  return new Pool();
}

async function insertStaff(pool, role, officeCode = null, details = {}) {
  const user = {
    id: randomUUID(),
    email: `${role}-${officeCode || "central"}-${randomUUID()}@example.test`,
    passwordHash: await hashPassword("StrongTestPassword123"),
    role,
    officeCode,
    fullName: `Test ${role}`,
    dateOfBirth: "1990-01-01",
    placeOfBirth: "Yaounde",
    gender: "Not specified",
    phone: "600000000",
    region: "Centre",
    ...details
  };
  await pool.query(
    `INSERT INTO users (id, email, password_hash, role, office_code, full_name, date_of_birth, place_of_birth, gender, phone, region)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [user.id, user.email, user.passwordHash, user.role, user.officeCode, user.fullName, user.dateOfBirth, user.placeOfBirth, user.gender, user.phone, user.region]
  );
  return { ...user, token: createToken({ id: user.id, role, office_code: officeCode }, "integration-test-secret-with-at-least-32-characters") };
}

function multipartPdf(fileName) {
  const boundary = "papertrail-test-boundary";
  const payload = [
    `--${boundary}`,
    `Content-Disposition: form-data; name="file"; filename="${fileName}"`,
    "Content-Type: application/pdf",
    "",
    "%PDF-1.4\nTest fixture",
    `--${boundary}--`,
    ""
  ].join("\r\n");
  return {
    payload,
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` }
  };
}

test("citizen request is routed through an agent and office-scoped review before updates are relayed", async () => {
  const pool = await createTestPool();
  const storageDirectory = await mkdtemp(path.join(os.tmpdir(), "papertrail-api-test-"));
  const app = await buildApp({
    pool,
    storageDirectory,
    jwtSecret: "integration-test-secret-with-at-least-32-characters"
  });
  try {
    // Accounts are created by the auth-service; the gateway only needs a valid token for an existing user.
    const citizen = await insertStaff(pool, "citizen");
    const agent = await insertStaff(pool, "agent");
    const centreOffice = await insertStaff(pool, "office", "identity-office");
    const littoralOffice = await insertStaff(pool, "office", "identity-littoral");
    const northWestOffice = await insertStaff(pool, "office", "identity-northwest");
    const auth = { authorization: `Bearer ${citizen.token}` };

    const missingSiteLocation = await app.inject({
      method: "POST",
      url: "/v1/requests",
      headers: auth,
      payload: { serviceCode: "location_permit" }
    });
    assert.equal(missingSiteLocation.statusCode, 400);
    assert.equal(missingSiteLocation.json().error.code, "LOCATION_REQUIRED");

    const offices = await app.inject({ method: "GET", url: "/v1/offices?serviceCode=national_id" });
    assert.equal(offices.statusCode, 200);
    assert.equal(offices.json().offices.length, 3);

    const draftResponse = await app.inject({
      method: "POST",
      url: "/v1/requests",
      headers: auth,
      payload: { serviceCode: "national_id", details: { description: "First application" } }
    });
    assert.equal(draftResponse.statusCode, 201);
    const requestId = draftResponse.json().request.id;

    const missingDocuments = await app.inject({
      method: "POST",
      url: `/v1/requests/${requestId}/submit`,
      headers: auth
    });
    assert.equal(missingDocuments.statusCode, 400);
    assert.equal(missingDocuments.json().error.code, "DOCUMENTS_MISSING");

    for (const documentType of ["birth_certificate", "identity_photo"]) {
      const upload = multipartPdf(`${documentType}.pdf`);
      const response = await app.inject({
        method: "POST",
        url: `/v1/requests/${requestId}/documents?type=${documentType}`,
        headers: { ...auth, ...upload.headers },
        payload: upload.payload
      });
      assert.equal(response.statusCode, 201, response.body);
    }

    const submitted = await app.inject({
      method: "POST",
      url: `/v1/requests/${requestId}/submit`,
      headers: auth
    });
    assert.equal(submitted.statusCode, 202, submitted.body);
    const claim = await app.inject({
      method: "POST",
      url: `/v1/agent/requests/${requestId}/claim`,
      headers: { authorization: `Bearer ${agent.token}` }
    });
    assert.equal(claim.statusCode, 200);

    const wrongServiceOffice = await app.inject({
      method: "POST",
      url: `/v1/agent/requests/${requestId}/forward`,
      headers: { authorization: `Bearer ${agent.token}` },
      payload: { officeCodes: ["civil-registry"], routingMode: "parallel" }
    });
    assert.equal(wrongServiceOffice.statusCode, 400);
    assert.equal(wrongServiceOffice.json().error.code, "INVALID_OFFICE");

    const forward = await app.inject({
      method: "POST",
      url: `/v1/agent/requests/${requestId}/forward`,
      headers: { authorization: `Bearer ${agent.token}` },
      payload: { officeCodes: ["identity-office", "identity-littoral"], routingMode: "parallel" }
    });
    assert.equal(forward.statusCode, 200);

    const unrelatedOfficeQueue = await app.inject({
      method: "GET",
      url: "/v1/office/requests",
      headers: { authorization: `Bearer ${northWestOffice.token}` }
    });
    assert.equal(unrelatedOfficeQueue.statusCode, 200);
    assert.equal(unrelatedOfficeQueue.json().requests.length, 0);

    const centreOfficeQueue = await app.inject({
      method: "GET",
      url: "/v1/office/requests",
      headers: { authorization: `Bearer ${centreOffice.token}` }
    });
    assert.equal(centreOfficeQueue.statusCode, 200);
    assert.equal(centreOfficeQueue.json().requests.length, 1);
    const correctOfficeQueue = await app.inject({
      method: "GET",
      url: "/v1/office/requests",
      headers: { authorization: `Bearer ${littoralOffice.token}` }
    });
    assert.equal(correctOfficeQueue.statusCode, 200);
    assert.equal(correctOfficeQueue.json().requests.length, 1);

    const centreUpdate = await app.inject({
      method: "POST",
      url: `/v1/office/requests/${requestId}/update`,
      headers: { authorization: `Bearer ${centreOffice.token}` },
      payload: { status: "in_progress", message: "Initial review is under way.", eta: "2026-12-10" }
    });
    assert.equal(centreUpdate.statusCode, 200);
    const officeUpdate = await app.inject({
      method: "POST",
      url: `/v1/office/requests/${requestId}/update`,
      headers: { authorization: `Bearer ${littoralOffice.token}` },
      payload: { status: "requires_information", message: "Please add the requested family record.", eta: "2026-12-15" }
    });
    assert.equal(officeUpdate.statusCode, 200);

    const agentUpdates = await app.inject({
      method: "GET",
      url: `/v1/agent/requests/${requestId}/office-updates`,
      headers: { authorization: `Bearer ${agent.token}` }
    });
    assert.equal(agentUpdates.statusCode, 200);
    assert.equal(agentUpdates.json().updates.length, 2);
    for (const update of agentUpdates.json().updates) {
      const relay = await app.inject({
        method: "POST",
        url: `/v1/agent/requests/${requestId}/relay`,
        headers: { authorization: `Bearer ${agent.token}` },
        payload: { officeUpdateId: update.id }
      });
      assert.equal(relay.statusCode, 200);
    }

    const citizenList = await app.inject({ method: "GET", url: "/v1/requests", headers: auth });
    assert.equal(citizenList.statusCode, 200);
    assert.equal(citizenList.json().requests[0].status, "requires_information");

    const reply = await app.inject({
      method: "POST",
      url: `/v1/requests/${requestId}/respond`,
      headers: auth,
      payload: { message: "I have attached the requested family document." }
    });
    assert.equal(reply.statusCode, 202);

    const agentQueue = await app.inject({
      method: "GET",
      url: "/v1/agent/requests",
      headers: { authorization: `Bearer ${agent.token}` }
    });
    assert.equal(agentQueue.statusCode, 200);
    assert.equal(agentQueue.json().requests[0].latest_citizen_response, "I have attached the requested family document.");

    const sequentialRoute = await app.inject({
      method: "POST",
      url: `/v1/agent/requests/${requestId}/forward`,
      headers: { authorization: `Bearer ${agent.token}` },
      payload: { officeCodes: ["identity-office", "identity-littoral"], routingMode: "sequential" }
    });
    assert.equal(sequentialRoute.statusCode, 200);
    let activeOfficeQueue = await app.inject({
      method: "GET",
      url: "/v1/office/requests",
      headers: { authorization: `Bearer ${centreOffice.token}` }
    });
    assert.equal(activeOfficeQueue.json().requests.length, 1);
    const queuedNextOffice = await app.inject({
      method: "GET",
      url: "/v1/office/requests",
      headers: { authorization: `Bearer ${littoralOffice.token}` }
    });
    assert.equal(queuedNextOffice.json().requests.length, 0);
    const firstApproval = await app.inject({
      method: "POST",
      url: `/v1/office/requests/${requestId}/update`,
      headers: { authorization: `Bearer ${centreOffice.token}` },
      payload: { status: "approved", message: "First office validation is complete.", eta: "2026-12-12" }
    });
    assert.equal(firstApproval.statusCode, 200);
    activeOfficeQueue = await app.inject({
      method: "GET",
      url: "/v1/office/requests",
      headers: { authorization: `Bearer ${littoralOffice.token}` }
    });
    assert.equal(activeOfficeQueue.json().requests.length, 1);
    const finalApproval = await app.inject({
      method: "POST",
      url: `/v1/office/requests/${requestId}/update`,
      headers: { authorization: `Bearer ${littoralOffice.token}` },
      payload: { status: "approved", message: "Second office validation is complete.", eta: "2026-12-14" }
    });
    assert.equal(finalApproval.statusCode, 200);
    assert.equal(finalApproval.json().request.status, "approved");

    const otherToken = (await insertStaff(pool, "citizen")).token;
    const otherAccess = await app.inject({
      method: "GET",
      url: `/v1/requests/${requestId}`,
      headers: { authorization: `Bearer ${otherToken}` }
    });
    assert.equal(otherAccess.statusCode, 404);
  } finally {
    await app.close();
    await rm(storageDirectory, { recursive: true, force: true });
  }
});

test("auth paths are forwarded to the auth-service and protected ones still need a token", async () => {
  const pool = await createTestPool();
  const storageDirectory = await mkdtemp(path.join(os.tmpdir(), "papertrail-api-test-"));
  const seen = [];
  const upstream = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      seen.push({ method: req.method, url: req.url, body, authorization: req.headers.authorization });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ from: "auth-service" }));
    });
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  process.env.AUTH_SERVICE_URL = `http://127.0.0.1:${upstream.address().port}`;
  const app = await buildApp({ pool, storageDirectory, jwtSecret: "integration-test-secret-with-at-least-32-characters" });
  try {
    const login = await app.inject({ method: "POST", url: "/v1/auth/login", payload: { email: "a@example.test", password: "x" } });
    assert.equal(login.statusCode, 200);
    assert.equal(login.json().from, "auth-service");
    assert.equal(seen[0].url, "/v1/auth/login");
    assert.deepEqual(JSON.parse(seen[0].body), { email: "a@example.test", password: "x" });

    // /v1/me is forwarded only for a valid token; otherwise the gateway answers 401 itself.
    assert.equal((await app.inject({ method: "GET", url: "/v1/me" })).statusCode, 401);
    const citizen = await insertStaff(pool, "citizen");
    const me = await app.inject({ method: "GET", url: "/v1/me", headers: { authorization: `Bearer ${citizen.token}` } });
    assert.equal(me.statusCode, 200);
    assert.equal(seen.at(-1).authorization, `Bearer ${citizen.token}`);
  } finally {
    delete process.env.AUTH_SERVICE_URL;
    await app.close();
    await new Promise((resolve) => upstream.close(resolve));
    await rm(storageDirectory, { recursive: true, force: true });
  }
});

test("an upload that finishes after submission cannot replace a submitted document", async () => {
  const pool = await createTestPool();
  const storageDirectory = await mkdtemp(path.join(os.tmpdir(), "papertrail-api-test-"));
  const app = await buildApp({ pool, storageDirectory, jwtSecret: "integration-test-secret-with-at-least-32-characters" });
  try {
    const auth = { authorization: `Bearer ${(await insertStaff(pool, "citizen")).token}` };
    const draft = await app.inject({ method: "POST", url: "/v1/requests", headers: auth, payload: { serviceCode: "national_id" } });
    const requestId = draft.json().request.id;
    for (const documentType of ["birth_certificate", "identity_photo"]) {
      const upload = multipartPdf(`${documentType}.pdf`);
      const response = await app.inject({
        method: "POST",
        url: `/v1/requests/${requestId}/documents?type=${documentType}`,
        headers: { ...auth, ...upload.headers },
        payload: upload.payload
      });
      assert.equal(response.statusCode, 201, response.body);
    }

    await app.listen({ port: 0, host: "127.0.0.1" });
    const late = multipartPdf("late.pdf");
    let slowRequest;
    const lateStatus = new Promise((resolve, reject) => {
      slowRequest = http.request({
        host: "127.0.0.1",
        port: app.server.address().port,
        method: "POST",
        path: `/v1/requests/${requestId}/documents?type=identity_photo`,
        headers: { ...auth, ...late.headers, "content-length": Buffer.byteLength(late.payload) }
      }, (response) => {
        response.resume();
        response.on("end", () => resolve(response.statusCode));
      });
      slowRequest.on("error", reject);
      slowRequest.write(late.payload.slice(0, 40));
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const submitted = await app.inject({ method: "POST", url: `/v1/requests/${requestId}/submit`, headers: auth });
    assert.equal(submitted.statusCode, 202, submitted.body);
    slowRequest.end(late.payload.slice(40));
    assert.equal(await lateStatus, 409);

    const detail = await app.inject({ method: "GET", url: `/v1/requests/${requestId}`, headers: auth });
    const names = detail.json().request.documents.map((document) => document.name).sort();
    assert.deepEqual(names, ["birth_certificate.pdf", "identity_photo.pdf"]);
    assert.equal((await readdir(storageDirectory)).length, 2);
  } finally {
    await app.close();
    await rm(storageDirectory, { recursive: true, force: true });
  }
});

test("citizens can edit their own drafts and profile until an application is being processed", async () => {
  const pool = await createTestPool();
  const storageDirectory = await mkdtemp(path.join(os.tmpdir(), "papertrail-api-test-"));
  const app = await buildApp({ pool, storageDirectory, jwtSecret: "integration-test-secret-with-at-least-32-characters" });
  const profile = {
    fullName: "Edit Test",
    dateOfBirth: "1995-02-10",
    placeOfBirth: "Douala",
    gender: "Female",
    phone: "699000000",
    region: "Littoral",
    nationality: "Cameroonian",
    motherName: "",
    fatherName: ""
  };
  async function signUp(email) {
    return { authorization: `Bearer ${(await insertStaff(pool, "citizen", null, { ...profile, email })).token}` };
  }
  try {
    const owner = await signUp("owner@example.test");
    const other = await signUp("other@example.test");
    const send = (method, url, headers, payload) => app.inject({ method, url, headers, payload });

    const draft = await send("POST", "/v1/requests", owner, { serviceCode: "land_title", location: "Centre", details: { parcel: "Lot 1" } });
    const url = `/v1/requests/${draft.json().request.id}`;
    const edited = await send("PATCH", url, owner, { location: "Littoral", details: { parcel: "Lot 2" } });
    assert.equal(edited.statusCode, 200, edited.body);
    const saved = (await send("GET", url, owner)).json().request;
    assert.equal(saved.location, "Littoral");
    assert.deepEqual(saved.details, { parcel: "Lot 2" });
    assert.equal((await send("PATCH", url, owner, { details: {} })).json().error.code, "LOCATION_REQUIRED");
    assert.equal((await send("PATCH", url, other, { location: "Taken", details: {} })).statusCode, 404);

    // A draft does not lock the profile.
    const renamed = await send("PATCH", "/v1/me", owner, { ...profile, fullName: "Edited Name", email: "new@example.test", role: "admin" });
    assert.equal(renamed.statusCode, 200, renamed.body);
    assert.equal(renamed.json().user.fullName, "Edited Name");
    assert.equal(renamed.json().user.email, "owner@example.test");
    assert.equal(renamed.json().user.role, "citizen");
    assert.equal((await send("PATCH", "/v1/me", owner, { ...profile, phone: "" })).statusCode, 400);
    assert.equal((await send("PATCH", "/v1/me", owner, { ...profile, dateOfBirth: "2999-01-01" })).json().error.code, "INVALID_DATE");

    await pool.query("UPDATE service_requests SET status = 'submitted' WHERE id = $1", [draft.json().request.id]);
    assert.equal((await send("PATCH", url, owner, { location: "Late", details: {} })).json().error.code, "REQUEST_NOT_EDITABLE");
    assert.equal((await send("PATCH", "/v1/me", owner, profile)).json().error.code, "PROFILE_LOCKED");
    const moved = await send("PATCH", "/v1/me", owner, { ...profile, fullName: "Edited Name", phone: "677000000", region: "Centre" });
    assert.equal(moved.statusCode, 200, moved.body);
    assert.equal(moved.json().user.phone, "677000000");
    await pool.query("UPDATE service_requests SET status = 'approved' WHERE id = $1", [draft.json().request.id]);
    assert.equal((await send("PATCH", "/v1/me", owner, profile)).statusCode, 200);

    const agent = await insertStaff(pool, "agent");
    assert.equal((await send("PATCH", "/v1/me", { authorization: `Bearer ${agent.token}` }, profile)).statusCode, 403);
  } finally {
    await app.close();
    await rm(storageDirectory, { recursive: true, force: true });
  }
});

test("citizens see which roles and offices accessed their applications", async () => {
  const pool = await createTestPool();
  const storageDirectory = await mkdtemp(path.join(os.tmpdir(), "papertrail-api-test-"));
  const app = await buildApp({ pool, storageDirectory, jwtSecret: "integration-test-secret-with-at-least-32-characters" });
  async function signUp(email) {
    return { authorization: `Bearer ${(await insertStaff(pool, "citizen", null, { email })).token}` };
  }
  try {
    const owner = await signUp("owner@example.test");
    const other = await signUp("other@example.test");
    const agentUser = await insertStaff(pool, "agent");
    const agent = { authorization: `Bearer ${agentUser.token}` };
    const office = { authorization: `Bearer ${(await insertStaff(pool, "office", "identity-littoral")).token}` };
    const send = (method, url, headers, payload) => app.inject({ method, url, headers, payload });
    const history = async (headers) => (await send("GET", "/v1/me/access", headers)).json().access;

    const draft = await send("POST", "/v1/requests", owner, { serviceCode: "national_id" });
    const id = draft.json().request.id;
    let documentId;
    for (const type of ["birth_certificate", "identity_photo"]) {
      const upload = multipartPdf(`${type}.pdf`);
      const response = await app.inject({ method: "POST", url: `/v1/requests/${id}/documents?type=${type}`, headers: { ...owner, ...upload.headers }, payload: upload.payload });
      documentId = response.json().document.id;
    }
    await send("POST", `/v1/requests/${id}/submit`, owner);
    await send("GET", `/v1/requests/${id}/documents/${documentId}`, owner);
    assert.deepEqual(await history(owner), [], "the citizen's own actions are not staff access");

    await send("GET", "/v1/agent/requests", agent);
    await send("GET", "/v1/agent/requests", agent);
    assert.equal((await send("GET", `/v1/requests/${id}/documents/${documentId}`, agent)).statusCode, 200);
    await send("POST", `/v1/agent/requests/${id}/claim`, agent);
    await send("POST", `/v1/agent/requests/${id}/forward`, agent, { officeCodes: ["identity-littoral"] });
    await send("GET", "/v1/office/requests", office);
    await send("GET", "/v1/office/requests", office);

    const access = await history(owner);
    const count = (action, role) => access.filter((entry) => entry.action === action && entry.role === role).length;
    assert.equal(count("request.view", "agent"), 1);
    assert.equal(count("request.view", "office"), 1);
    assert.equal(count("request.claim", "agent"), 1);
    assert.equal(count("request.forward", "agent"), 1);
    assert.equal(access.length, 5);
    assert.equal(access.find((entry) => entry.role === "office").office, "Littoral Identity Office");
    const read = access.find((entry) => entry.action === "document.read");
    assert.equal(read.document, "Recent passport-style photo");
    assert.equal(read.requestId, id);
    assert.ok(access.every((entry) => entry.purpose && entry.createdAt));
    assert.ok(!JSON.stringify(access).includes(agentUser.fullName), "staff names are not shown");

    await pool.query("UPDATE audit_events SET created_at = $1 WHERE action = 'request.view'", [new Date(Date.now() - 25 * 60 * 60 * 1000)]);
    await send("GET", "/v1/agent/requests", agent);
    assert.equal((await history(owner)).filter((entry) => entry.action === "request.view" && entry.role === "agent").length, 2);

    assert.deepEqual(await history(other), []);
    assert.equal((await send("GET", "/v1/me/access", agent)).statusCode, 403);
  } finally {
    await app.close();
    await rm(storageDirectory, { recursive: true, force: true });
  }
});
