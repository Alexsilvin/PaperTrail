import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { SIGN_IN_PATH, api, getSession, saveSession } from '../api.js';
import { GENDERS, REGIONS, isLocalPhone, localPhone } from '../profile.js';
import AuthLayout from '../pages/AuthLayout.jsx';

const today = () => new Date().toISOString().slice(0, 10);
const read = (form) => Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, key === 'password' ? value : value.trim()]));

/**
 * Portal sign-up for testing with the API. The public pages in src/pages are the real design;
 * remove this page once they connect to accounts, and update SIGN_IN_PATH in api.js.
 */
export default function SignUp() {
  const [step, setStep] = useState(1);
  const [show, setShow] = useState(false);
  const [terms, setTerms] = useState(true);
  const [err, setErr] = useState({});
  const [details, setDetails] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { search } = useLocation();

  const next = (e) => {
    e.preventDefault();
    const v = read(e.currentTarget);
    const er = {};
    if (!v.fullName) er.fullName = 'Enter your full name as on your documents.';
    if (!isLocalPhone(v.phone)) er.phone = 'Enter your 9-digit number, for example 6 00 00 00 00.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) er.email = 'Enter an email like name@example.com.';
    if (v.password.length < 12 || !/[a-z]/.test(v.password) || !/[A-Z]/.test(v.password) || !/\d/.test(v.password)) er.password = 'Use at least 12 characters with uppercase, lowercase and a number.';
    if (!terms) er.terms = 'Please accept the terms to continue.';
    setErr(er);
    if (!Object.keys(er).length) {
      setDetails({ ...details, ...v });
      setStep(2);
    }
  };

  const back = (e) => {
    setDetails({ ...details, ...read(e.currentTarget.form) });
    setErr({});
    setMsg('');
    setStep(1);
  };

  const create = async (e) => {
    e.preventDefault();
    const v = read(e.currentTarget);
    const er = {};
    if (!v.dateOfBirth || v.dateOfBirth >= today()) er.dateOfBirth = 'Enter a date of birth in the past.';
    if (!v.placeOfBirth) er.placeOfBirth = 'Enter your place of birth.';
    if (!v.gender) er.gender = 'Choose the option on your identity record.';
    if (!v.region) er.region = 'Choose your region.';
    if (!v.passwordAcknowledged) er.passwordAcknowledged = 'Please confirm this to continue.';
    setErr(er);
    setMsg('');
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const body = JSON.stringify({ ...details, ...v, phone: `+237${localPhone(details.phone)}`, passwordAcknowledged: true });
      saveSession(await api('/v1/auth/register', { method: 'POST', body }));
      navigate({ pathname: '/app', search }, { replace: true });
    } catch (error) {
      setMsg(error.message);
      setBusy(false);
    }
  };

  if (getSession()) return <Navigate to={{ pathname: '/app', search }} replace />;

  const invalid = (name) => (err[name] ? 'true' : undefined);
  const problem = (name) => err[name] && <em role="alert">{err[name]}</em>;
  return (
    <AuthLayout photo="desk.jpg" photoAlt="A registrar stamping a certificate" photoCaption="Photo: stamping a certificate" cardTitle="Your first certified copy starts here." cardText="Create an account once and use it with every council on PaperTrail.">
      <div className="steps">
        <span>{step === 1 ? 'Step 1 of 2 · Your details' : 'Step 2 of 2 · Your birth record'}</span>
        <div><i className="on" /><i className={step > 1 ? 'on' : ''} /></div>
      </div>

      {step === 1 && (
        <form key="details" onSubmit={next} noValidate className="portal-auth">
          <div className="auth__heading">
            <h1>Create your account</h1>
            <p>One account for every council request.</p>
          </div>
          <label className="afld"><span>Full name, as on your documents</span>
            <input name="fullName" defaultValue={details.fullName} placeholder="For example, Elise Mbarga" autoComplete="name" maxLength={160} aria-invalid={invalid('fullName')} />
            {problem('fullName')}
          </label>
          <label className="afld"><span>Phone number</span>
            <span className="afld__box afld__box--prefix"><b>+237</b><input name="phone" defaultValue={details.phone} inputMode="tel" placeholder="6 00 00 00 00" autoComplete="tel-national" aria-invalid={invalid('phone')} /></span>
            {problem('phone')}
          </label>
          <label className="afld"><span>Email</span>
            <input name="email" type="email" defaultValue={details.email} placeholder="name@example.com" autoComplete="email" aria-invalid={invalid('email')} />
            {problem('email') || <small>You will use it to sign in.</small>}
          </label>
          <label className="afld"><span>Password</span>
            <span className="afld__box">
              <input name="password" type={show ? 'text' : 'password'} defaultValue={details.password} placeholder="Choose a password" autoComplete="new-password" aria-invalid={invalid('password')} />
              <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
            </span>
            {problem('password') || <small>At least 12 characters, with uppercase, lowercase and a number.</small>}
          </label>
          <label className="check check--solid"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /><i /> I have read the terms of use and the privacy notice.</label>
          {err.terms && <p className="afld__err" role="alert">{err.terms}</p>}
          <button className="btn btn--ink btn--wide" type="submit">Continue</button>
          <p className="auth__switch">Already have an account? <Link to={{ pathname: SIGN_IN_PATH, search }}>Sign in</Link></p>
        </form>
      )}

      {step === 2 && (
        <form key="record" onSubmit={create} noValidate className="portal-auth">
          <div className="auth__heading">
            <h1>Your birth record</h1>
            <p>Offices need these details to find your record. Enter them as they appear on your documents.</p>
          </div>
          <label className="afld"><span>Date of birth</span>
            <input name="dateOfBirth" type="date" max={today()} defaultValue={details.dateOfBirth} autoComplete="bday" aria-invalid={invalid('dateOfBirth')} />
            {problem('dateOfBirth')}
          </label>
          <label className="afld"><span>Place of birth</span>
            <input name="placeOfBirth" defaultValue={details.placeOfBirth} placeholder="For example, Garoua" maxLength={120} aria-invalid={invalid('placeOfBirth')} />
            {problem('placeOfBirth')}
          </label>
          <label className="afld"><span>Gender, as on your identity record</span>
            <select name="gender" defaultValue={details.gender || ''} aria-invalid={invalid('gender')}>
              <option value="">Select</option>
              {GENDERS.map((g) => <option key={g}>{g}</option>)}
            </select>
            {problem('gender')}
          </label>
          <label className="afld"><span>Region where you live</span>
            <select name="region" defaultValue={details.region || ''} aria-invalid={invalid('region')}>
              <option value="">Select your region</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
            {problem('region')}
          </label>
          <label className="check check--solid"><input name="passwordAcknowledged" type="checkbox" /><i /> I will remember my password and keep it private. It can’t be reset online yet.</label>
          {err.passwordAcknowledged && <p className="afld__err" role="alert">{err.passwordAcknowledged}</p>}
          {msg && <p className="auth__msg" role="alert">{msg}</p>}
          <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Creating your account…' : 'Create account'}</button>
          <button className="btn btn--line btn--wide" type="button" disabled={busy} onClick={back}>Change my details</button>
        </form>
      )}
    </AuthLayout>
  );
}
