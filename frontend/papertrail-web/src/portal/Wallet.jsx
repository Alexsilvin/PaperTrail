import { useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { Answers, PageHead } from './Parts.jsx';
import { formatDate, officeFor, shortId } from './requests.js';
import { SAMPLE_DOCUMENTS } from './sampleDocuments.js';

/** Nothing issues documents yet, so real accounts see approved applications and can look at marked samples. */
export default function Wallet({ requests, offices }) {
  const [sample, setSample] = useState(false);
  const approved = requests.filter((request) => request.status === 'approved');

  return (
    <>
      <PageHead kicker="Issued documents" title="Document wallet" />
      {sample ? <SampleWallet onClose={() => setSample(false)} /> : (
        <>
          <div className="empty-state wallet-empty">
            <Icon name="wallet" size={34} />
            <h2>No issued documents yet</h2>
            <p>Signed documents from offices will be kept here. PaperTrail can’t issue digital documents yet, so ask the office how to collect an approved one.</p>
            <button type="button" className="quiet" onClick={() => setSample(true)}>See a sample wallet</button>
          </div>
          {approved.length > 0 && (
            <section className="section-block">
              <div className="section-title"><h2>Approved applications</h2><small>Approval is not the document itself.</small></div>
              <ul className="waiting">
                {approved.map((request) => (
                  <li key={request.id}>
                    <div><strong>{request.service_name}</strong><small>Approved by {officeFor(request, offices)} · Request {shortId(request.id)}</small></div>
                    <Link className="quiet" to={`/app/applications/${request.id}`}>View application</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

function SampleWallet({ onClose }) {
  const [chosen, setChosen] = useState(SAMPLE_DOCUMENTS[0]);
  const valid = chosen.status === 'valid';
  return (
    <>
      <div className="wallet-banner"><p><strong>Sample only.</strong> These documents are invented to show how the wallet will look.</p><button type="button" className="quiet" onClick={onClose}>Close sample</button></div>
      <div className="wallet">
        <ul className="wallet__list">
          {SAMPLE_DOCUMENTS.map((document) => (
            <li key={document.id}>
              <button type="button" aria-pressed={document.id === chosen.id} onClick={() => setChosen(document)}>
                <DocumentStatus status={document.status} /><strong>{document.name}</strong><small>{document.issuer} · {formatDate(document.issued)}</small>
              </button>
            </li>
          ))}
        </ul>
        <article className="certificate">
          <p className="eyebrow">Sample · {chosen.number}</p>
          <h2>{chosen.name}</h2>
          <DocumentStatus status={chosen.status} />
          <Answers items={[['Holder', chosen.holder], ['Issued by', chosen.issuer], ['Issue date', formatDate(chosen.issued)], ['Status', valid ? 'Valid' : `Revoked: ${chosen.reason}`]]} />
          <p className="fine-print">{valid ? 'Sharing by QR code, link or PDF will be available once offices can sign documents here.' : 'A revoked document can’t be shared or used.'}</p>
        </article>
      </div>
    </>
  );
}

function DocumentStatus({ status }) {
  return <span className={`status ${status === 'valid' ? 'status-approved' : 'status-rejected'}`}>{status === 'valid' ? 'Valid' : 'Revoked'}</span>;
}
