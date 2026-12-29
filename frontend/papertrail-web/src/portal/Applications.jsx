import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';
import { Land } from '../components/Motion.jsx';
import { Answers, PageHead, Status, Track } from './Parts.jsx';
import { answersFor } from './serviceForms.js';
import { FILE_TYPES, etaFor, fileProblem, formatDate, formatDateTime, isActive, labelFor, officeFor, openDocument, shortId } from './requests.js';

const FILTERS = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'info', label: 'Info requested', match: (request) => request.status === 'requires_information' },
  { key: 'active', label: 'In progress', match: isActive },
  { key: 'approved', label: 'Approved', match: (request) => request.status === 'approved' },
  { key: 'rejected', label: 'Not approved', match: (request) => request.status === 'rejected' },
  { key: 'draft', label: 'Draft', match: (request) => request.status === 'draft' },
];

export default function Applications({ token, services, requests, offices, refresh, tell }) {
  const { id } = useParams();
  const sent = Boolean(useLocation().state?.sent);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const words = query.trim().toLowerCase();
  const shown = requests
    .filter(FILTERS.find((item) => item.key === filter).match)
    .filter((request) => [request.id, request.service_name, request.location, officeFor(request, offices)].join(' ').toLowerCase().includes(words));
  const selected = id ? requests.find((request) => request.id === id) : shown[0];

  return (
    <>
      <PageHead title="My applications">
        <Link className="primary" to="/app/services">New request</Link>
      </PageHead>

      {!requests.length ? <div className="empty-state">You have no applications yet. <Link to="/app/services">Choose a service</Link> to start one.</div> : (
        <div className={id ? 'archive has-choice' : 'archive'}>
          <div className="filters">
            <div role="group" aria-label="Filter by status">
              {FILTERS.map((item) => {
                const count = requests.filter(item.match).length;
                return (count > 0 || item.key === filter) && <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>{item.label} ({count})</button>;
              })}
            </div>
            <label><span className="visually-hidden">Search applications</span><Icon name="search" size={18} /><input type="search" placeholder="Search ID, service or place" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          </div>
          <ul className="cards">
            {shown.map((request) => (
              <li key={request.id}>
                <Link to={`/app/applications/${request.id}`} state={{ keepScroll: true }} aria-current={request.id === selected?.id ? 'true' : undefined}>
                  <span><code>{shortId(request.id)}</code><Status value={request.status} /></span>
                  <strong>{request.service_name}</strong>
                  <small><span>{officeFor(request, offices)}</span><span>{formatDate(request.created_at)}</span></small>
                </Link>
              </li>
            ))}
            {!shown.length && <li className="empty-state">Nothing matches this filter.</li>}
          </ul>
          {selected ? <Dossier key={selected.id} request={selected} sent={sent} service={services.find((service) => service.code === selected.service_code)} offices={offices} token={token} refresh={refresh} tell={tell} />
            : id && <div className="empty-state">This application was not found.</div>}
        </div>
      )}
    </>
  );
}

function Dossier({ request, sent, service, offices, token, refresh, tell }) {
  const updates = [...request.updates].reverse();
  const draft = request.status === 'draft';
  return (
    <article className="dossier">
      <Link className="text-button dossier__back" to="/app/applications">← All applications</Link>
      <header>
        <div><code>Request {shortId(request.id)}</code>{sent && !draft ? <Land as="span" delay={200}><Status value={request.status} /></Land> : <Status value={request.status} />}</div>
        <h2>{request.service_name}</h2>
        <dl>
          <div><dt>Office</dt><dd>{officeFor(request, offices)}</dd></div>
          <div><dt>Office estimate</dt><dd>{etaFor(request)}</dd></div>
          <div><dt>Started</dt><dd>{formatDate(request.created_at)}</dd></div>
        </dl>
        <Track request={request} sent={sent} />
      </header>

      {draft ? (
        <div className="dossier__draft"><p>This application has not been sent. Add the missing documents, then submit it.</p><Link className="primary" to={`/app/drafts/${request.id}`}>Continue draft</Link></div>
      ) : (
        <section>
          <h3>Timeline</h3>
          <ol className="timeline">
            {updates.map((update) => (
              <li key={update.id}>
                <div><strong>{labelFor(update.status)}</strong><time dateTime={update.created_at}>{formatDateTime(update.created_at)}</time></div>
                <p>{update.message}</p>
                {update.eta && <small>Office estimate: {formatDate(update.eta)}</small>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {request.status === 'requires_information' && <Reply request={request} service={service} token={token} refresh={refresh} tell={tell} />}

      <details>
        <summary><Icon name="chevron" size={18} />Your answers and documents</summary>
        <Answers items={answersFor(request.service_code, request.details)} />
        <ul className="dossier__files">
          {request.documents.map((document) => (
            <li key={document.id}><Icon name="file" size={18} /><button type="button" className="text-button" onClick={() => openDocument(token, request.id, document.id).catch((error) => tell('error', error.message))}>{document.name}</button></li>
          ))}
        </ul>
        <p className="fine-print">Full request ID: <code>{request.id}</code></p>
      </details>
    </article>
  );
}

function Reply({ request, service, token, refresh, tell }) {
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const documents = [...(service?.requiredDocuments || []), ...(service?.optionalDocuments || [])];

  function choose(event) {
    const chosen = event.target.files?.[0] || null;
    const problem = chosen ? fileProblem(chosen) : '';
    tell(problem ? 'error' : '', problem);
    if (problem) event.target.value = '';
    setFile(problem ? null : chosen);
  }

  async function send(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    tell();
    try {
      if (file) {
        const body = new FormData();
        body.append('file', file);
        await api(`/v1/requests/${request.id}/documents?type=${encodeURIComponent(form.get('type'))}`, { token, method: 'POST', body });
      }
      await api(`/v1/requests/${request.id}/respond`, { token, method: 'POST', body: JSON.stringify({ message: form.get('message') }) });
      await refresh();
      tell('success', 'Your reply was sent to the agent.');
    } catch (error) {
      tell('error', error.message);
      setBusy(false);
    }
  }

  return (
    <form className="form-grid reply" onSubmit={send}>
      <h3 className="wide">Reply to the office</h3>
      <label className="wide">Your message<textarea name="message" rows="3" maxLength="1000" placeholder="Add a short note for the agent" required /></label>
      <label className="wide"><span>Attach a document<em> (optional)</em></span><input type="file" accept={FILE_TYPES} disabled={busy} onChange={choose} /></label>
      {file && (
        <label className="wide">Which document is this?
          <select name="type" required defaultValue=""><option value="" disabled>Choose a document</option>{documents.map((document) => <option key={document.type} value={document.type}>{document.label}</option>)}</select>
          {request.documents.length > 0 && <small>It replaces any file you already sent for the same document.</small>}
        </label>
      )}
      <button className="primary" disabled={busy}>{busy ? 'Sending…' : 'Send reply to agent'}</button>
    </form>
  );
}
