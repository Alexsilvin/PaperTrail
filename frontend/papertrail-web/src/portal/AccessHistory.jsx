import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';
import { PageHead } from './Parts.jsx';
import { formatDate, formatDateTime, shortId } from './requests.js';

const ROLES = { agent: 'PaperTrail agent', office: 'Office staff', admin: 'PaperTrail administrator' };

const ACTIONS = {
  'request.view': () => 'Saw your details, answers and list of documents',
  'document.read': (entry) => (entry.document ? `Opened: ${entry.document}` : 'Opened one of your documents'),
  'request.claim': () => 'Took on your application',
  'request.forward': () => 'Sent your application to an office',
  'office.request_update': () => 'Recorded an update on your application',
  'request.relay_update': () => 'Sent you an office update',
};

export default function AccessHistory({ token }) {
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [onlyDocuments, setOnlyDocuments] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setError('');
    api('/v1/me/access', { token })
      .then((result) => { if (current) setHistory(result); })
      .catch((problem) => { if (current) setError(problem.message); });
    return () => { current = false; };
  }, [token, attempt]);

  const all = history?.access || [];
  const documents = all.filter((entry) => entry.action === 'document.read');
  const shown = onlyDocuments ? documents : all;
  const days = Object.entries(groupByDay(shown));

  return (
    <>
      <PageHead kicker="Your personal data" title="Access history" />
      <p className="guidance"><strong>What this shows:</strong> each time an agent or office used one of your applications, and why. Looking through a work list counts once per person each day. Your own visits are not listed.</p>

      {error && <div className="empty-state" role="alert">{error} <button type="button" className="text-button" onClick={() => setAttempt(attempt + 1)}>Try again</button></div>}
      {!history && !error && <p className="loading">Loading…</p>}
      {history && !all.length && <div className="empty-state">Nobody has accessed your applications yet. Entries appear here after you submit one.</div>}

      {all.length > 0 && (
        <>
          <div className="filters access-filters">
            <div role="group" aria-label="Filter the history">
              <button type="button" aria-pressed={!onlyDocuments} onClick={() => setOnlyDocuments(false)}>All access ({all.length})</button>
              <button type="button" aria-pressed={onlyDocuments} onClick={() => setOnlyDocuments(true)}>Documents opened ({documents.length})</button>
            </div>
          </div>
          {!shown.length && <div className="empty-state">Nobody has opened your documents yet.</div>}
          {days.map(([day, entries]) => (
            <section className="access-day" key={day}>
              <h2>{day}</h2>
              <ol>
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <Icon name={entry.action === 'document.read' ? 'file' : 'eye'} size={20} />
                    <div>
                      <strong>{ACTIONS[entry.action]?.(entry) || entry.action}</strong>
                      <p>{entry.office ? `${entry.office} · ${ROLES[entry.role]}` : ROLES[entry.role]}</p>
                    </div>
                    <dl>
                      <div><dt>Purpose</dt><dd>{entry.purpose}</dd></div>
                      <div><dt>Application</dt><dd><Link to={`/app/applications/${entry.requestId}`}>{entry.serviceName}, {shortId(entry.requestId)}</Link></dd></div>
                    </dl>
                    <time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt).split(' · ')[1]}</time>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          {history.truncated && <p className="fine-print access-note">Only the latest {all.length} entries are shown.</p>}
          <p className="fine-print access-note">The legal basis for each access is not recorded yet, and you can’t report an access from this page yet.</p>
        </>
      )}
    </>
  );
}

function groupByDay(entries) {
  const days = {};
  for (const entry of entries) (days[formatDate(entry.createdAt)] ||= []).push(entry);
  return days;
}
