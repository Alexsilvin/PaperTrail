import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
import { api, getSession, saveSession } from '../api.js';

const REGIONS = ['Adamawa', 'Centre', 'East', 'Far North', 'Littoral', 'North', 'North-West', 'South', 'South-West', 'West'];
const today = () => new Date().toISOString().slice(0, 10);

export default function SignUp() {
  const [step, setStep] = useState(1);
  const [show, setShow] = useState(false);
  const [terms, setTerms] = useState(true);
  const [err, setErr] = useState({});
  const [details, setDetails] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { search } = useLocation();

  const next = (e) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const er = {};
    if (!String(d.get('name')).trim()) er.name = 'Enter your full name as on your documents.';
    if (!/^\d{9}$/.test(String(d.get('phone')).replace(/[\s.-]/g, ''))) er.phone = 'Enter your 9-digit number, for example 6 00 00 00 00.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.get('email')).trim())) er.email = 'Enter an email like name@example.com.';
    const birth = String(d.get('dateOfBirth'));
    if (!birth || birth >= today()) er.dateOfBirth = 'Enter a date of birth in the past.';
    if (!String(d.get('placeOfBirth')).trim()) er.placeOfBirth = 'Enter your place of birth.';
    if (!d.get('gender')) er.gender = 'Choose the option on your identity record.';
    if (!d.get('region')) er.region = 'Choose your region.';
    const pw = String(d.get('pw'));
    if (pw.length < 12 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) er.pw = 'Use at least 12 characters with uppercase, lowercase and a number.';
    if (!d.get('passwordAcknowledged')) er.ack = 'Confirm that you will keep your password safe.';
    if (!terms) er.terms = 'Please accept the terms to continue.';
    setErr(er);
    if (!Object.keys(er).length) {
      setDetails({
        fullName: String(d.get('name')).trim(),
        phone: `+237${String(d.get('phone')).replace(/[\s.-]/g, '')}`,
        email: String(d.get('email')).trim(),
        dateOfBirth: birth,
        placeOfBirth: String(d.get('placeOfBirth')).trim(),
        gender: d.get('gender'),
        region: d.get('region'),
        nationality: String(d.get('nationality')).trim(),
        motherName: String(d.get('motherName')).trim(),
        fatherName: String(d.get('fatherName')).trim(),
        password: pw,
        passwordAcknowledged: true,
      });
      setStep(2);
    }
  };

  const confirm = async (e) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code'));
    if (!/^\d{6}$/.test(code)) return setErr({ code: 'Enter the 6 digits we sent you.' });
    setErr({});
    setBusy(true);
    try {
      saveSession(await api('/v1/auth/register', { method: 'POST', body: JSON.stringify(details) }));
      navigate({ pathname: '/app', search }, { replace: true });
    } catch (error) {
      setErr({ code: error.message });
      setBusy(false);
    }
  };

  if (getSession()) return <Navigate to={{ pathname: '/app', search }} replace />;

  return (
    <AuthLayout photo="desk.jpg" photoAlt="A registrar stamping a certificate" photoCaption="Photo: stamping a certificate" cardTitle="Your first certified copy starts here." cardText="Create an account once and use it with every council on PaperTrail.">
      <div className="steps">
        <span>{step === 1 ? 'Step 1 of 2 · Your details' : 'Step 2 of 2 · Confirm your phone'}</span>
        <div><i className="on" /><i className={step > 1 ? 'on' : ''} /></div>
      </div>

        {/* Stays mounted while hidden, so "Change my details" keeps what was typed. */}
        <form onSubmit={next} noValidate style={step === 1 ? undefined : { display: 'none' }}>
          <div className="auth__heading">
            <h1>Create your account</h1>
            <p>One account for every council request. We confirm your phone number so we know it is you.</p>
          </div>
          <label className="afld"><span>Full name, as on your documents</span>
            <input name="name" placeholder="For example, Elise Mbarga" autoComplete="name" aria-invalid={err.name ? 'true' : undefined} />
            {err.name && <em role="alert">{err.name}</em>}
          </label>
          <label className="afld"><span>Phone number</span>
            <span className="afld__box afld__box--prefix"><b>+237</b><input name="phone" inputMode="tel" placeholder="6 00 00 00 00" autoComplete="tel-national" aria-invalid={err.phone ? 'true' : undefined} /></span>
            {err.phone && <em role="alert">{err.phone}</em>}
          </label>
          <label className="afld"><span>Email</span>
            <input name="email" type="email" placeholder="name@example.com" autoComplete="email" aria-invalid={err.email ? 'true' : undefined} />
            {err.email && <em role="alert">{err.email}</em>}
          </label>
          <label className="afld"><span>Date of birth</span>
            <input name="dateOfBirth" type="date" max={today()} autoComplete="bday" aria-invalid={err.dateOfBirth ? 'true' : undefined} />
            {err.dateOfBirth && <em role="alert">{err.dateOfBirth}</em>}
          </label>
          <label className="afld"><span>Place of birth</span>
            <input name="placeOfBirth" maxLength={120} aria-invalid={err.placeOfBirth ? 'true' : undefined} />
            {err.placeOfBirth && <em role="alert">{err.placeOfBirth}</em>}
          </label>
          <label className="afld"><span>Gender, as on your identity record</span>
            <select name="gender" defaultValue="" aria-invalid={err.gender ? 'true' : undefined}>
              <option value="" disabled>Select</option>
              <option>Female</option>
              <option>Male</option>
              <option>Other / not specified</option>
            </select>
            {err.gender && <em role="alert">{err.gender}</em>}
          </label>
          <label className="afld"><span>Region</span>
            <select name="region" defaultValue="" aria-invalid={err.region ? 'true' : undefined}>
              <option value="" disabled>Select your region</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
            {err.region && <em role="alert">{err.region}</em>}
          </label>
          <label className="afld"><span>Nationality</span>
            <input name="nationality" defaultValue="Cameroonian" maxLength={80} />
          </label>
          <label className="afld"><span>Mother’s full name (if known)</span>
            <input name="motherName" autoComplete="off" />
          </label>
          <label className="afld"><span>Father’s full name (if known)</span>
            <input name="fatherName" autoComplete="off" />
          </label>
          <label className="afld"><span>Password</span>
            <span className="afld__box">
              <input name="pw" type={show ? 'text' : 'password'} placeholder="Choose a password" autoComplete="new-password" aria-invalid={err.pw ? 'true' : undefined} />
              <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
            </span>
            {err.pw ? <em role="alert">{err.pw}</em> : <small>At least 12 characters, with uppercase, lowercase and a number.</small>}
          </label>
          <label className="check check--solid"><input name="passwordAcknowledged" type="checkbox" /><i /> I will remember my password and keep it private. PaperTrail cannot recover it.</label>
          {err.ack && <p className="afld__err" role="alert">{err.ack}</p>}
          <label className="check check--solid"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /><i /> I have read the terms of use and the privacy notice.</label>
          {err.terms && <p className="afld__err" role="alert">{err.terms}</p>}
          <button className="btn btn--ink btn--wide" type="submit">Create account</button>
          <p className="auth__switch">Already have an account? <Link to={{ pathname: '/signin', search }}>Sign in</Link></p>
        </form>

      {step === 2 && (
        <form onSubmit={confirm} noValidate>
          <div className="auth__heading">
            <h1>Confirm your phone</h1>
            <p>Phone checks are not live yet, so no SMS is sent. Enter any 6 digits to create your account.</p>
          </div>
          <label className="afld"><span>6-digit code</span>
            <input name="code" inputMode="numeric" maxLength={6} placeholder="000000" autoComplete="one-time-code" aria-invalid={err.code ? 'true' : undefined} />
            {err.code && <em role="alert">{err.code}</em>}
          </label>
          <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Creating your account…' : 'Confirm'}</button>
          <button className="btn btn--line btn--wide" type="button" disabled={busy} onClick={() => { setErr({}); setStep(1); }}>Change my details</button>
        </form>
      )}
    </AuthLayout>
  );
}
