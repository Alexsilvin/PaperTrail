import { useState } from "react";
import { Answers } from "./Parts.jsx";
import { formatDate, openDocument } from "./requests.js";
import { answersFor } from "./serviceForms.js";

export default function StaffConsole({ user, queue, token, busy, onRefresh, onAction, onRelay, offices }) {
  const isAgent = user.role === "agent" || user.role === "admin";
  return <section className="section-block">
    <div className="section-title"><div><p className="eyebrow">{isAgent ? "Agent work queue" : "Office review queue"}</p><h1>{isAgent ? "Application intake" : "Requests routed to your office"}</h1></div><button className="quiet" onClick={onRefresh}>Refresh</button></div>
    <p className="guidance">Applicant documents contain sensitive personal data. Open only what you need to process an assigned request.</p>
    {queue.length ? <div className="staff-list">{queue.map((item) => <StaffRequest key={item.id} item={item} isAgent={isAgent} token={token} busy={busy} onAction={onAction} onRelay={onRelay} offices={offices} />)}</div> : <div className="empty-state">No requests are waiting for your role.</div>}
  </section>;
}

function StaffRequest({ item, isAgent, token, busy, onAction, onRelay, offices }) {
  const [officeStatus, setOfficeStatus] = useState("in_progress");
  const [officeMessage, setOfficeMessage] = useState("");
  const [eta, setEta] = useState("");
  const [routingMode, setRoutingMode] = useState("parallel");
  const [selectedOffices, setSelectedOffices] = useState([]);
  const claimed = item.assigned_agent;
  const answers = answersFor(item.service_code, item.details);
  const serviceOffices = offices.filter((office) => office.serviceCode === item.service_code);

  function toggleOffice(code) {
    setSelectedOffices((current) => current.includes(code)
      ? current.filter((officeCode) => officeCode !== code)
      : [...current, code]);
  }

  return <article className="staff-card">
    <div className="staff-card-head"><div><p className="eyebrow">{item.service_code} · {item.location}</p><h3>{item.citizen_name}</h3><p>{item.citizen_email} · {item.citizen_phone}</p><p>{formatDate(item.citizen_date_of_birth)} · {item.citizen_place_of_birth} · {item.citizen_nationality}</p><p>Parent/guardian: {item.citizen_mother_name || "—"} / {item.citizen_father_name || "—"}</p></div><span className={`status status-${item.status}`}>{labelStatus(item.status)}</span></div>
    <p>Request <code>{item.id}</code></p>
    {item.location !== "Not specified" && <p>Location: {item.location}</p>}
    {answers.length > 0 && <details className="updates"><summary>Applicant’s answers</summary><Answers items={answers} /></details>}
    {isAgent && item.office_tasks?.length > 0 && <div className="route-summary">
      <strong>Current office route</strong>
      {item.office_tasks.map((task) => <span key={task.office_code}>Stage {task.stage}: {task.office_code} · {labelStatus(task.status)}</span>)}
    </div>}
    <div className="staff-docs"><strong>Documents</strong>{(item.documents || []).map((doc) => <button key={doc.id} className="text-button" onClick={() => openDocument(token, item.id, doc.id).catch((error) => window.alert(error.message))}>{doc.name} ({doc.type})</button>)}</div>
    {isAgent && !claimed && <button className="primary" disabled={busy} onClick={() => onAction(`/v1/agent/requests/${item.id}/claim`)}>Claim request</button>}
    {isAgent && claimed && item.status === "claimed" && <form className="form-grid office-form" onSubmit={(event) => {
      event.preventDefault();
      onAction(`/v1/agent/requests/${item.id}/forward`, "POST", { officeCodes: selectedOffices, routingMode });
      setSelectedOffices([]);
    }}>
      <fieldset className="wide route-options">
        <legend>Choose responsible office(s)</legend>
        {serviceOffices.map((office) => <label key={office.code} className="route-option">
          <input type="checkbox" checked={selectedOffices.includes(office.code)} onChange={() => toggleOffice(office.code)} />
          <span>{office.name} — {office.municipality}, {office.region}</span>
        </label>)}
      </fieldset>
      <label className="wide">How should they review?
        <select value={routingMode} onChange={(event) => setRoutingMode(event.target.value)}>
          <option value="parallel">At the same time (parallel)</option>
          <option value="sequential">One after another, in selection order</option>
        </select>
      </label>
      {routingMode === "sequential" && selectedOffices.length > 1 && <small className="wide">Review order: {selectedOffices.map((code, index) => `${index + 1}. ${serviceOffices.find((office) => office.code === code)?.name || code}`).join(" → ")}</small>}
      <button className="primary" disabled={busy || !selectedOffices.length}>Forward to selected office(s)</button>
    </form>}
    {isAgent && claimed && <div className="relay-area"><button className="quiet" disabled={busy} onClick={() => onRelay(item.id)}>Check and relay office update</button><small>Relay forwards new office messages and their estimated completion dates to the citizen.</small></div>}
    {!isAgent && <form className="form-grid office-form" onSubmit={(event) => {
      event.preventDefault();
      onAction(`/v1/office/requests/${item.id}/update`, "POST", { status: officeStatus, message: officeMessage, eta: eta || null });
      setOfficeMessage("");
    }}>
      <label>Decision / progress<select value={officeStatus} onChange={(event) => setOfficeStatus(event.target.value)}><option value="in_progress">In progress</option><option value="requires_information">More information needed</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label>
      <label>Estimated completion (optional)<input type="date" value={eta} onChange={(event) => setEta(event.target.value)} /></label>
      <label className="wide">Message to agent<textarea rows="2" maxLength="1000" value={officeMessage} onChange={(event) => setOfficeMessage(event.target.value)} required /></label>
      <button className="primary" disabled={busy}>Send update to agent</button>
    </form>}
  </article>;
}

function labelStatus(status = "") {
  return status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
