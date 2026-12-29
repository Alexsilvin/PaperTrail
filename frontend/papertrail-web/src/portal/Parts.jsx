import Icon from '../components/Icon.jsx';
import { FILE_TYPES, formatSize, labelFor } from './requests.js';

export function Status({ value }) {
  return <span className={`status status-${value}`}>{labelFor(value)}</span>;
}

const STEPS = ['Sent', 'With an office', 'Decision'];

/** How far an application has come. The status next to it says what is happening now. */
export function Track({ request, sent = false }) {
  const { status, target_office: office } = request;
  const reached = status === 'draft' ? 0 : ['approved', 'rejected'].includes(status) ? 3 : office ? 2 : 1;
  const names = status === 'approved' ? [...STEPS.slice(0, 2), 'Approved'] : status === 'rejected' ? [...STEPS.slice(0, 2), 'Not approved'] : STEPS;
  return (
    <span className={`track track-${status} ${sent ? 'is-sent' : ''}`} role="img" aria-label={reached ? `Step ${reached} of 3: ${names[reached - 1]}` : 'Not sent yet'}>
      {names.map((name, index) => <span key={index} className={index < reached ? 'is-reached' : ''}><i /><small>{name}</small></span>)}
    </span>
  );
}

export function PageHead({ title, lead, children }) {
  return (
    <div className="page-head">
      <div><h1>{title}</h1>{lead && <p>{lead}</p>}</div>
      {children}
    </div>
  );
}

export function Answers({ items }) {
  return <dl className="answers">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{String(value)}</dd></div>)}</dl>;
}

/**
 * One checklist line. `file` is either a document stored by the API or a File chosen but not sent yet.
 */
export function EvidenceRow({ document, required, file, stored, busy, onPick, onOpen, onRemove }) {
  return (
    <li className={`evidence ${file ? 'is-filled' : ''} ${required ? '' : 'is-optional'}`}>
      <Icon name={file ? 'file' : 'upload'} size={22} />
      <div className="evidence__text">
        <strong>{document.label} <span>({required ? 'required' : 'optional'})</span></strong>
        <small>{file ? `${file.name} · ${formatSize(file.size)}` : 'PDF, JPG or PNG · max 12 MB'}</small>
      </div>
      {file && <span className="evidence__state">{stored ? 'Uploaded · pending office check' : 'Ready to send'}</span>}
      <div className="evidence__actions">
        {stored && <button type="button" className="text-button" onClick={onOpen}>View<span className="visually-hidden"> {document.label}</span></button>}
        {file && <button type="button" className="text-button" disabled={busy} onClick={onRemove}>Remove<span className="visually-hidden"> {document.label}</span></button>}
        <label className="quiet file-button">
          {file ? 'Replace' : 'Select file'}<span className="visually-hidden"> for {document.label}</span>
          <input
            className="visually-hidden"
            type="file"
            accept={FILE_TYPES}
            disabled={busy}
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = '';
              if (chosen) onPick(chosen);
            }}
          />
        </label>
      </div>
    </li>
  );
}
