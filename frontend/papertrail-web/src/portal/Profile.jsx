import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import Icon from '../components/Icon.jsx';
import { GENDERS, REGIONS, isLocalPhone, localPhone } from '../profile.js';
import { formatDate, isActive, toDateInput } from './requests.js';

export default function Profile({ user, token, requests, updateUser, tell }) {
  const [editing, setEditing] = useState(false);
  return (
    <article className="postcard">
      <div className="postcard__inner">
        <header>
          <div><p className="eyebrow">PaperTrail · Citizen record</p><h1>Citizen postal card</h1><p>{editing ? 'Enter your details as they appear on your birth certificate or identity record.' : 'The details you entered yourself.'}</p></div>
          <div className="postage" aria-hidden="true"><span>PT</span><small>Self-entered</small></div>
        </header>
        {editing
          ? <ProfileForm user={user} token={token} requests={requests} updateUser={updateUser} tell={tell} onClose={() => setEditing(false)} />
          : <ProfileCard user={user} requests={requests} onEdit={() => { tell(); setEditing(true); }} />}
      </div>
    </article>
  );
}

function ProfileCard({ user, requests, onEdit }) {
  const holder = [
    ['Legal full name', user.fullName, 'is-name'],
    ['Date of birth', formatDate(user.dateOfBirth)],
    ['Nationality', user.nationality],
    ['Place of birth', user.placeOfBirth],
    ['Gender', user.gender],
    ['Mother’s name', user.motherName],
    ['Father’s name', user.fatherName],
  ];
  const contact = [['Email address', user.email], ['Phone number', user.phone], ['Region', user.region], ['Account ID', user.id, 'is-code'], ['Notifications', 'In this portal only']];
  return (
    <>
      <div className="postcard__sides">
        <section>
          <h2>I. Registered holder <Icon name="card" size={20} /></h2>
          <dl className="holder">{holder.map(([label, value, kind = '']) => <div key={label} className={kind}><dt>{label}</dt><dd>{value || 'Not given'}</dd></div>)}</dl>
        </section>
        <section>
          <h2>II. Contact <Icon name="mail" size={20} /></h2>
          <dl className="reach">{contact.map(([label, value, kind = '']) => <div key={label} className={kind}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </section>
      </div>
      <dl className="postcard__foot">
        <div><dt>Applications</dt><dd>{String(requests.length).padStart(2, '0')}</dd></div>
        <div><dt>Account type</dt><dd>Citizen</dd></div>
        <div><dt>Form prefill</dt><dd>On</dd></div>
      </dl>
      <div className="postcard__end">
        <p>This card fills in your application forms. It is not an official document, and offices keep the official records.</p>
        <div><button type="button" className="quiet" onClick={onEdit}>Edit details</button><Link className="primary" to="/app/services">New request</Link></div>
      </div>
    </>
  );
}

function ProfileForm({ user, token, requests, updateUser, tell, onClose }) {
  const [busy, setBusy] = useState(false);
  const today = toDateInput(new Date().toISOString());
  // The API enforces this too: staff see these details while they process an application.
  const locked = requests.some((request) => isActive(request) || request.status === 'requires_information');

  async function save(event) {
    event.preventDefault();
    const entered = Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, value.trim()]));
    // An unchanged number is left as it is, even if it is not a Cameroonian one.
    if (entered.phone !== user.phone) {
      if (!isLocalPhone(entered.phone)) return tell('error', 'Enter your 9-digit phone number, for example +237 6 00 00 00 00.');
      entered.phone = `+237${localPhone(entered.phone)}`;
    }
    setBusy(true);
    tell();
    try {
      // Locked fields are not part of the form data, so start from the current profile.
      const result = await api('/v1/me', { token, method: 'PATCH', body: JSON.stringify({ ...user, dateOfBirth: toDateInput(user.dateOfBirth), ...entered }) });
      updateUser(result.user);
      tell('success', 'Your profile was updated.');
      onClose();
    } catch (error) {
      tell('error', error.message);
      setBusy(false);
    }
  }

  return (
    <form className="profile-form" onSubmit={save}>
      <fieldset disabled={locked}>
        <legend>I. Registered holder</legend>
        {locked && <p className="guidance"><strong>Locked for now:</strong> these details can’t change while an application is being processed. You can still update your contact details.</p>}
        <div className="form-grid">
          <label className="wide">Legal full name<input name="fullName" defaultValue={user.fullName} maxLength={160} autoComplete="name" required /></label>
          <label>Date of birth<input name="dateOfBirth" type="date" max={today} defaultValue={toDateInput(user.dateOfBirth)} required /></label>
          <label>Nationality<input name="nationality" defaultValue={user.nationality} maxLength={80} required /></label>
          <label>Place of birth<input name="placeOfBirth" defaultValue={user.placeOfBirth} maxLength={120} required /></label>
          <label>Gender, as on your identity record<Choice name="gender" value={user.gender} options={GENDERS} /></label>
          <label><span>Mother’s full name<em> (optional)</em></span><input name="motherName" defaultValue={user.motherName} maxLength={160} /></label>
          <label><span>Father’s full name<em> (optional)</em></span><input name="fatherName" defaultValue={user.fatherName} maxLength={160} /></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>II. Contact</legend>
        <div className="form-grid">
          <label>Phone number<input name="phone" type="tel" defaultValue={user.phone} autoComplete="tel" required /></label>
          <label>Region<Choice name="region" value={user.region} options={REGIONS} /></label>
        </div>
        <p className="fine-print">Your email address, {user.email}, is your sign-in name and can’t be changed here.</p>
      </fieldset>
      <div className="sheet__actions">
        <button type="button" className="quiet" disabled={busy} onClick={() => { tell(); onClose(); }}>Cancel</button>
        <small>Applications you already saved keep their own answers.</small>
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  );
}

function Choice({ name, value, options }) {
  return <select name={name} defaultValue={value} required>{[...new Set([value, ...options])].map((option) => <option key={option}>{option}</option>)}</select>;
}
