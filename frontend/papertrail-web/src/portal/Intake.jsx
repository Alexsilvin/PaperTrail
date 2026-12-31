import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';
import { EvidenceRow } from './Parts.jsx';
import { SERVICE_FORMS } from './serviceForms.js';
import { fileProblem, openDocument, shortId, toDateInput } from './requests.js';

function uploadFile(token, requestId, type, file) {
  const body = new FormData();
  body.append('file', file);
  return api(`/v1/requests/${requestId}/documents?type=${encodeURIComponent(type)}`, { token, method: 'POST', body });
}

const missingFrom = (service, documents) => service.requiredDocuments.filter((document) => !documents[document.type]);
const missingMessage = (missing) => `Add the required documents before submitting: ${missing.map((document) => document.label).join(', ')}.`;

/** Read the questions as the `details` and `location` the API stores. */
function readAnswers(element, form) {
  const details = Object.fromEntries([...new FormData(element)].map(([name, value]) => [name, value.trim()]).filter(([, value]) => value));
  return { details, location: form.location.map((name) => details[name]).filter(Boolean).join(' · ') };
}

const isSubmitting = (event) => event.nativeEvent.submitter?.value === 'submit';

/** New application: nothing is stored until the citizen saves the draft or submits. */
export function NewApplication({ user, token, services, refresh, tell }) {
  const { code } = useParams();
  const navigate = useNavigate();
  const [files, setFiles] = useState({});
  const [busy, setBusy] = useState(false);
  const service = services.find((item) => item.code === code);
  const form = SERVICE_FORMS[code];
  if (!service || !form) return <Navigate to="/app/services" replace />;

  function pick(type, file) {
    const problem = fileProblem(file);
    tell(problem ? 'error' : '', problem);
    if (!problem) setFiles((current) => ({ ...current, [type]: file }));
  }

  async function save(event) {
    event.preventDefault();
    const submitting = isSubmitting(event);
    const missing = missingFrom(service, files);
    if (submitting && missing.length) return tell('error', missingMessage(missing));

    const answers = readAnswers(event.currentTarget, form);
    setBusy(true);
    tell();
    let id;
    try {
      const created = await api('/v1/requests', { token, method: 'POST', body: JSON.stringify({ serviceCode: code, ...answers }) });
      id = created.request.id;
      for (const [type, file] of Object.entries(files)) await uploadFile(token, id, type, file);
      if (submitting) await api(`/v1/requests/${id}/submit`, { token, method: 'POST' });
      await refresh();
      const next = submitting ? `/app/applications/${id}` : `/app/drafts/${id}`;
      tell('success', submitting ? `Application submitted. Your request ID is ${shortId(id)}.` : 'Draft saved.', next);
      navigate(next, { replace: true, state: { sent: submitting } });
    } catch (error) {
      if (id) {
        // The draft exists already, so continue there instead of creating a second one.
        await refresh();
        tell('error', `Your draft was saved, but a later step failed: ${error.message}`, `/app/drafts/${id}`);
        navigate(`/app/drafts/${id}`, { replace: true });
      } else {
        tell('error', error.message);
        setBusy(false);
      }
    }
  }

  return (
    <Sheet services={services} service={service} form={form}>
      <form onSubmit={save}>
        <Questions form={form} user={user} aside="From your profile. You can change it for this request." />
        <Evidence service={service} documents={files} busy={busy} onPick={pick} onRemove={(type) => setFiles((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== type)))} />
        <Actions busy={busy} note="Save a draft to finish later. After you submit, the answers can’t be changed." />
      </form>
    </Sheet>
  );
}

/** Saved draft: documents are stored as soon as they are chosen, answers when the citizen saves or submits. */
export function DraftApplication({ token, services, requests, refresh, tell }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const request = requests.find((item) => item.id === id);
  if (!request) return <div className="empty-state">This draft was not found. <Link to="/app/applications">Go to My applications</Link></div>;
  if (request.status !== 'draft') return <Navigate to={`/app/applications/${id}`} replace />;
  const service = services.find((item) => item.code === request.service_code);
  const form = SERVICE_FORMS[request.service_code];
  const documents = Object.fromEntries(request.documents.map((document) => [document.type, document]));

  async function run(action, success) {
    setBusy(true);
    tell();
    try {
      await action();
      await refresh();
      tell('success', success);
    } catch (error) {
      tell('error', error.message);
    } finally {
      setBusy(false);
    }
  }

  function pick(type, file) {
    const problem = fileProblem(file);
    if (problem) return tell('error', problem);
    return run(() => uploadFile(token, id, type, file), `${file.name} uploaded.`);
  }

  async function save(event) {
    event.preventDefault();
    const submitting = isSubmitting(event);
    const missing = missingFrom(service, documents);
    if (submitting && missing.length) return tell('error', missingMessage(missing));

    const { details, location } = readAnswers(event.currentTarget, form);
    // Keep answers this form does not ask for, for example from a draft made before the form changed.
    const asked = new Set([...form.identity, ...form.fields].map((field) => field.name));
    const other = Object.fromEntries(Object.entries(request.details || {}).filter(([name]) => !asked.has(name)));
    const body = JSON.stringify({ details: { ...other, ...details }, location });
    if (!submitting) return run(() => api(`/v1/requests/${id}`, { token, method: 'PATCH', body }), 'Draft saved.');

    setBusy(true);
    tell();
    try {
      await api(`/v1/requests/${id}`, { token, method: 'PATCH', body });
      await api(`/v1/requests/${id}/submit`, { token, method: 'POST' });
      tell('success', `Application submitted. Your request ID is ${shortId(id)}.`, `/app/applications/${id}`);
      navigate(`/app/applications/${id}`, { replace: true, state: { sent: true } });
      await refresh();
    } catch (error) {
      tell('error', error.message);
      setBusy(false);
    }
  }

  return (
    <Sheet services={services} service={service} form={form}>
      <form onSubmit={save}>
        <Questions form={form} saved={request.details || {}} aside={`Request ID ${shortId(id)}`} />
        <Evidence
          service={service}
          documents={documents}
          stored
          busy={busy}
          onPick={pick}
          onOpen={(type) => openDocument(token, id, documents[type].id).catch((error) => tell('error', error.message))}
          onRemove={(type) => run(() => api(`/v1/requests/${id}/documents/${documents[type].id}`, { token, method: 'DELETE' }), 'Document removed.')}
        />
        <Actions busy={busy} note="Documents are saved as you add them. Save the draft to keep changes to your answers." />
      </form>
    </Sheet>
  );
}

function Questions({ form, user, saved, aside }) {
  const question = (field) => <Question key={field.name} field={field} prefilled={!saved && field.from ? user[field.from] || '' : ''} saved={saved?.[field.name]} />;
  return (
    <>
      <Section number="1" title={form.identityTitle} aside={aside}><div className="form-grid form-grid--three">{form.identity.map(question)}</div></Section>
      <Section number="2" title={form.detailsTitle}><div className="form-grid">{form.fields.map(question)}</div></Section>
    </>
  );
}

function Actions({ busy, note }) {
  return (
    <div className="sheet__actions">
      <button className="quiet" value="draft" disabled={busy}>Save draft</button>
      <small>{note}</small>
      <button className="primary" value="submit" disabled={busy}>{busy ? 'Sending…' : 'Submit application'}</button>
    </div>
  );
}

function Sheet({ services, service, form, children }) {
  return (
    <>
      <nav className="crumbs" aria-label="Services">
        <p><Link to="/app/services">Services</Link> / <span>{service.name}</span></p>
        <ul>{services.filter((item) => item.code !== service.code && SERVICE_FORMS[item.code]).map((item) => <li key={item.code}><Link to={`/app/services/${item.code}`}>{SERVICE_FORMS[item.code].short}</Link></li>)}</ul>
      </nav>
      <article className="sheet">
        <header className="sheet__head">
          <h1><Icon name={form.icon} size={28} />{form.title}</h1>
          <span className="status status-draft">Draft</span>
          <p>{form.intro}</p>
        </header>
        <p className="guidance"><strong>Before you start:</strong> {service.guidance}</p>
        {children}
      </article>
    </>
  );
}

function Section({ number, title, aside, children }) {
  return (
    <section className="sheet__section">
      <div className="sheet__title"><h2>{number}. {title}</h2>{aside && <small>{aside}</small>}</div>
      {children}
    </section>
  );
}

function Question({ field, prefilled, saved }) {
  const { name, label, options, placeholder, required, type = 'text' } = field;
  const value = saved ?? prefilled;
  const isText = type === 'text' || type === 'tel';
  return (
    <label className={prefilled ? 'is-prefilled' : ''}>
      <span>{label}{!required && <em> (optional)</em>}</span>
      {options
        ? <select name={name} required={required} defaultValue={saved}>{options.map((option) => <option key={option}>{option}</option>)}</select>
        : <input name={name} required={required} defaultValue={type === 'date' ? toDateInput(value) : value} type={type} placeholder={placeholder} maxLength={isText ? 110 : undefined} max={type === 'date' ? toDateInput(new Date().toISOString()) : undefined} min={type === 'number' ? 1 : undefined} step={type === 'number' ? 'any' : undefined} />}
    </label>
  );
}

function Evidence({ service, documents, stored, busy, onPick, onOpen, onRemove }) {
  const { requiredDocuments: required, optionalDocuments: optional } = service;
  const done = required.length - missingFrom(service, documents).length;
  const row = (document, isRequired) => (
    <EvidenceRow
      key={document.type}
      document={document}
      required={isRequired}
      file={documents[document.type]}
      stored={stored}
      busy={busy}
      onPick={(file) => onPick(document.type, file)}
      onOpen={() => onOpen(document.type)}
      onRemove={() => onRemove(document.type)}
    />
  );
  return (
    <Section number="3" title="Supporting documents" aside={`${done} of ${required.length} required ${stored ? 'uploaded' : 'added'}`}>
      <div className="meter" aria-hidden="true"><i style={{ transform: `scaleX(${required.length ? done / required.length : 1})` }} /></div>
      <ul className="evidence-list">{required.map((document) => row(document, true))}{optional.map((document) => row(document, false))}</ul>
    </Section>
  );
}
