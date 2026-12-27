import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { PageHead, Status } from './Parts.jsx';
import { etaFor, formatDate, isActive, officeFor, shortId } from './requests.js';

export default function Dashboard({ user, requests, offices }) {
  const waiting = requests.filter((request) => request.status === 'requires_information');
  const counts = [
    { label: 'Active requests', note: 'With an agent or office', icon: 'brief', value: requests.filter(isActive).length },
    { label: 'Action required', note: 'An office asked you for more', icon: 'bell', value: waiting.length, alert: waiting.length > 0 },
    { label: 'Office approved', note: 'Approved by the office', icon: 'shield', value: requests.filter((request) => request.status === 'approved').length },
  ];

  return (
    <>
      <PageHead kicker="Overview" title={`Welcome, ${user.fullName}`}>
        <Link className="primary" to="/app/services">New request</Link>
      </PageHead>

      <ul className="tallies">
        {counts.map((count) => (
          <li key={count.label} className={count.alert ? 'is-alert' : ''}>
            <span>{count.label}<Icon name={count.icon} size={20} /></span>
            <b>{String(count.value).padStart(2, '0')}</b>
            <small>{count.note}</small>
          </li>
        ))}
      </ul>

      {waiting.map((request) => {
        const update = [...request.updates].reverse().find((item) => item.status === 'requires_information');
        return (
          <section className="notice-card" key={request.id}>
            <div className="notice-card__top">
              <Status value={request.status} /><code>{shortId(request.id)}</code>
              {update && <small>Relayed by an agent · {formatDate(update.created_at)}</small>}
            </div>
            <div className="notice-card__body">
              <div>
                <h2>{request.service_name}, {officeFor(request, offices)}</h2>
                {update && <p><strong>Office message:</strong> “{update.message}”</p>}
              </div>
              <Link className="primary" to={`/app/applications/${request.id}`}>Reply and upload</Link>
            </div>
          </section>
        );
      })}

      <section className="section-block">
        <div className="section-title"><h2>My applications</h2><small>Office dates are estimates, not guarantees.</small></div>
        {requests.length ? (
          <table className="ledger-table">
            <thead><tr><th>Request ID</th><th>Service</th><th>Office</th><th>Office estimate</th><th>Status</th></tr></thead>
            <tbody>
              {requests.slice(0, 5).map((request) => (
                <tr key={request.id}>
                  <td data-label="Request ID"><Link to={`/app/applications/${request.id}`}>{shortId(request.id)}</Link></td>
                  <td data-label="Service">{request.service_name}</td>
                  <td data-label="Office">{officeFor(request, offices)}</td>
                  <td data-label="Office estimate" className="is-type">{etaFor(request)}</td>
                  <td data-label="Status"><Status value={request.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <div className="empty-state">You have no applications yet. <Link to="/app/services">Choose a service</Link> to start one.</div>}
        {requests.length > 5 && <Link className="text-button" to="/app/applications">See all {requests.length} applications</Link>}
      </section>
    </>
  );
}
