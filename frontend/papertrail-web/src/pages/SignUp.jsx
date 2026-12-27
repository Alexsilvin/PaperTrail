import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import AuthCard, { Field } from './AuthCard.jsx';
import Icon from '../components/Icon.jsx';
import { api, getSession, saveSession } from '../api.js';
import { GENDERS, REGIONS, isLocalPhone, localPhone } from '../profile.js';

const today = () => new Date().toISOString().slice(0, 10);

function validate(v) {
  const er = {};
  if (!v.fullName) er.fullName = 'Enter your full name as on your birth record.';
  if (!v.dateOfBirth || v.dateOfBirth >= today()) er.dateOfBirth = 'Enter a date of birth in the past.';
  if (!v.placeOfBirth) er.placeOfBirth = 'Enter your place of birth.';
  if (!v.gender) er.gender = 'Choose the option on your identity record.';
  if (!v.region) er.region = 'Choose your region.';
  if (!isLocalPhone(v.phone)) er.phone = 'Enter your 9-digit number, for example +237 6 00 00 00 00.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) er.email = 'Enter an email like name@example.com.';
  if (v.password.length < 12 || !/[a-z]/.test(v.password) || !/[A-Z]/.test(v.password) || !/\d/.test(v.password)) er.password = 'Use at least 12 characters with uppercase, lowercase and a number.';
  if (v.confirm !== v.password) er.confirm = 'The two passwords do not match.';
  if (!v.passwordAcknowledged) er.passwordAcknowledged = 'Confirm that you will remember and protect your password.';
  return er;
}

export default function SignUp() {
  const [err, setErr] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { search } = useLocation();

  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, /^(password|confirm)$/.test(key) ? value : value.trim()]));
    const er = validate(v);
    setErr(er);
    setMsg('');
    const first = [...form.elements].find((field) => er[field.name]);
    if (first) return first.focus();
    setBusy(true);
    try {
      const details = { ...v, phone: `+237${localPhone(v.phone)}`, passwordAcknowledged: true };
      delete details.confirm;
      const body = JSON.stringify(details);
      saveSession(await api('/v1/auth/register', { method: 'POST', body }));
      navigate({ pathname: '/app', search }, { replace: true });
    } catch (error) {
      setMsg(error.message);
      setBusy(false);
    }
  };

  if (getSession()) return <Navigate to={{ pathname: '/app', search }} replace />;

  const invalid = (name) => (err[name] ? 'true' : undefined);
  return (
    <AuthCard
      wide
      back={{ pathname: '/signin', search }}
      backLabel="Back to sign in"
      action={<Link className="pill pill--action" to={{ pathname: '/signin', search }}><Icon name="login" size={18} stroke={2} />Sign in</Link>}
      kicker="Citizen enrolment · Birth-record identity"
      title="Create your citizen account"
      intro="Enter your legal details exactly as they appear on your birth certificate or identity record. Public registration creates citizen accounts only."
    >
      <form onSubmit={submit} noValidate className="ledger__form">
        <div className="ledger__grid">
          <Field label="Legal full name (as on birth record)" error={err.fullName} wide>
            <input name="fullName" placeholder="For example, Elise Mbarga" autoComplete="name" aria-invalid={invalid('fullName')} />
          </Field>
          <Field label="Date of birth" error={err.dateOfBirth}>
            <input name="dateOfBirth" type="date" max={today()} autoComplete="bday" aria-invalid={invalid('dateOfBirth')} />
          </Field>
          <Field label="Place of birth" error={err.placeOfBirth}>
            <input name="placeOfBirth" placeholder="For example, Garoua" maxLength={120} aria-invalid={invalid('placeOfBirth')} />
          </Field>
          <Field label="Gender, as on your identity record" error={err.gender}>
            <select name="gender" defaultValue="" aria-invalid={invalid('gender')}>
              <option value="">Select</option>
              {GENDERS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Region" error={err.region}>
            <select name="region" defaultValue="" aria-invalid={invalid('region')}>
              <option value="">Select your region</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Nationality">
            <input name="nationality" defaultValue="Cameroonian" maxLength={80} />
          </Field>
          <Field label="Phone number" icon="phone" error={err.phone}>
            <input name="phone" type="tel" placeholder="+237 6XX XXX XXX" autoComplete="tel" aria-invalid={invalid('phone')} />
          </Field>
          <Field label="Email address" icon="mail" error={err.email} wide>
            <input name="email" type="email" placeholder="name@example.com" autoComplete="email" aria-invalid={invalid('email')} />
          </Field>
          <Field label="Password" error={err.password} hint="At least 12 characters, with uppercase, lowercase and a number.">
            <input name="password" type="password" placeholder="Minimum 12 characters" autoComplete="new-password" aria-invalid={invalid('password')} />
          </Field>
          <Field label="Confirm password" error={err.confirm}>
            <input name="confirm" type="password" placeholder="Re-enter password" autoComplete="new-password" aria-invalid={invalid('confirm')} />
          </Field>
        </div>
        <details className="ledger__more">
          <summary>Add your parents’ names (optional)</summary>
          <div className="ledger__grid">
            <Field label="Mother’s full name"><input name="motherName" autoComplete="off" /></Field>
            <Field label="Father’s full name"><input name="fatherName" autoComplete="off" /></Field>
          </div>
        </details>
        <div className="ledger__ack">
          <label className="check">
            <input name="passwordAcknowledged" type="checkbox" aria-invalid={invalid('passwordAcknowledged')} /><i />
            <span><b>Password responsibility:</b> I understand that I must remember and protect my password, and that PaperTrail stores only a one-way cryptographic hash.</span>
          </label>
          {err.passwordAcknowledged && <p className="afld__err" role="alert">{err.passwordAcknowledged}</p>}
        </div>
        {msg && <p className="auth__msg" role="alert">{msg}</p>}
        <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Creating your account…' : 'Create citizen account'}</button>
      </form>
    </AuthCard>
  );
}
