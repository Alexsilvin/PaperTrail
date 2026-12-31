import { Link } from 'react-router-dom';
import { Land } from '../components/Motion.jsx';
import { PageHead, Status, Track } from './Parts.jsx';
import { etaFor, formatDate, isActive, officeFor, officeMessage, shortId } from './requests.js';

const RECENT = 5;

/** What is happening with the citizen's applications, in one or two sentences. */
function summarise(requests) {
  if (!requests.length) return 'Choose a service to start your first application.';
  const count = (match) => requests.filter(match).length;
  const waiting = count((request) => request.status === 'requires_information');
  const active = count(isActive);
  const drafts = count((request) => request.status === 'draft');
  const parts = [
    waiting && `${waiting} ${waiting > 1 ? 'applications need' : 'application needs'} your reply.`,
    active && `${active} ${active > 1 ? 'are' : 'is'} being processed.`,
    drafts && `${drafts} ${drafts > 1 ? 'drafts are' : 'draft is'} not sent yet.`,
  ].filter(Boolean);
  return parts.join(' ') || 'Nothing is waiting for you.';
}

export default function Dashboard({ user, requests, offices }) {
  const waiting = requests.filter((request) => request.status === 'requires_information');

  return (
    <>
      <PageHead title={`Welcome, ${user.fullName}`} lead={summarise(requests)}>
        <Link className="primary" to="/app/services">New request</Link>
      </PageHead>

      {waiting.map((request) => <Letter key={request.id} request={request} office={officeFor(request, offices)} />)}

      <section className="section-block">
        <div className="section-title"><h2>My applications</h2>{requests.length > 0 && <small>Office dates are estimates, not guarantees.</small>}</div>
        {requests.length ? (
          <ul className="ledger">
            {requests.slice(0, RECENT).map((request) => (
              <li key={request.id}>
                <Link to={request.status === 'draft' ? `/app/drafts/${request.id}` : `/app/applications/${request.id}`}>
                  <span className="ledger__name"><strong>{request.service_name}</strong><small>{officeFor(request, offices)} · <code>{shortId(request.id)}</code></small></span>
                  <Track request={request} />
                  <span className="ledger__state"><Status value={request.status} />{request.eta && isActive(request) && <small>{etaFor(request)}</small>}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <div className="empty-state">You have no applications yet. <Link to="/app/services">Choose a service</Link> to start one.</div>}
        {requests.length > RECENT && <Link className="text-button ledger__more" to="/app/applications">See all {requests.length} applications</Link>}
      </section>
    </>
  );
}

/** An office asked for something: shown as a letter, with the date as its postmark. */
function Letter({ request, office }) {
  const update = [...request.updates].reverse().find((item) => item.status === 'requires_information');
  const [day, month, year] = formatDate(update?.created_at || request.created_at).split(' ');
  return (
    <section className="letter" aria-label={`Message from ${office}`}>
      <div className="letter__text">
        <p className="letter__from">From <strong>{office}</strong></p>
        <h2>{update ? officeMessage(update, office) : 'This office needs more information from you.'}</h2>
        <p>About your request for: {request.service_name}, <code>{shortId(request.id)}</code></p>
        <Link className="primary" to={`/app/applications/${request.id}`}>Reply and upload</Link>
      </div>
      <Land className="postmark" rot={-11} delay={120}><span><b>{day} {month}</b>{year}</span></Land>
    </section>
  );
}
