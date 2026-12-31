import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
import { api } from '../api.js';

const REGIONS = ['Adamawa', 'Centre', 'East', 'Far North', 'Littoral', 'North', 'North-West', 'South', 'South-West', 'West'];
const GENDERS = ['Female', 'Male', 'Prefer not to say'];
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUp() {
  const [step, setStep] = useState(1);
  const [show, setShow] = useState(false);
  const [show2, setShow2] = useState(false);
  const [terms, setTerms] = useState(true);
  const [err, setErr] = useState({});
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [serverMsg, setServerMsg] = useState('');
  const navigate = useNavigate();

  const next = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    const er = {};
    if (!String(d.name).trim()) er.name = 'Enter your full name as on your documents.';
    if (!emailRe.test(String(d.email).trim())) er.email = 'Enter an email like name@example.com. We send your code there.';
    if (String(d.phone).replace(/[\s.-]/g, '').match(/^\d{9}$/) === null) er.phone = 'Enter your 9-digit number, for example 6 00 00 00 00.';
    const pw = String(d.pw);
    if (pw.length < 12 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) er.pw = 'Use at least 12 characters with uppercase, lowercase and a number.';
    if (String(d.pw2) !== pw) er.pw2 = 'The two passwords do not match.';
    if (!terms) er.terms = 'Please accept the terms to continue.';
    setErr(er);
    if (!Object.keys(er).length) {
      setForm((f) => ({ ...f, name: String(d.name).trim(), email: String(d.email).trim().toLowerCase(), phone: String(d.phone).replace(/[\s.-]/g, ''), pw }));
      setStep(2);
    }
  };

  const create = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    const er = {};
    const today = new Date().toISOString().slice(0, 10);
    if (!d.dob || d.dob >= today) er.dob = 'Enter your date of birth.';
    if (!String(d.pob).trim()) er.pob = 'Enter your place of birth.';
    if (!d.gender) er.gender = 'Choose one option.';
    if (!d.region) er.region = 'Choose your region.';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    setServerMsg('');
    try {
      await api.register({
        fullName: form.name,
        email: form.email,
        password: form.pw,
        passwordAcknowledged: terms,
        phone: `+237${form.phone}`,
        dateOfBirth: d.dob,
        placeOfBirth: String(d.pob).trim(),
        gender: d.gender,
        region: d.region,
        motherName: String(d.mother || '').trim(),
        fatherName: String(d.father || '').trim(),
      });
      navigate('/verify-email', { state: { email: form.email } });
    } catch (ex) {
      setServerMsg(ex.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout photo="desk.jpg" photoAlt="A registrar stamping a certificate" photoCaption="Photo: stamping a certificate" cardTitle="Your first certified copy starts here." cardText="Create an account once and use it with every council on PaperTrail.">
      <div className="steps">
        <span>{step === 1 ? 'Step 1 of 3 · Your account' : 'Step 2 of 3 · About you'}</span>
        <div><i className="on" /><i className={step > 1 ? 'on' : ''} /><i /></div>
      </div>

      {step === 1 && (
        <form onSubmit={next} noValidate>
          <div className="auth__heading">
            <h1>Create your account</h1>
            <p>One account for every council request. We email you a code to confirm your address.</p>
          </div>
          <label className="afld"><span>Full name, as on your documents</span>
            <input name="name" defaultValue={form.name} placeholder="For example, Elise Mbarga" autoComplete="name" aria-invalid={err.name ? 'true' : undefined} />
            {err.name && <em role="alert">{err.name}</em>}
          </label>
          <label className="afld"><span>Email address</span>
            <input name="email" type="email" defaultValue={form.email} placeholder="name@example.com" autoComplete="email" aria-invalid={err.email ? 'true' : undefined} />
            {err.email && <em role="alert">{err.email}</em>}
          </label>
          <label className="afld"><span>Phone number</span>
            <span className="afld__box afld__box--prefix"><b>+237</b><input name="phone" defaultValue={form.phone} inputMode="tel" placeholder="6 00 00 00 00" autoComplete="tel-national" aria-invalid={err.phone ? 'true' : undefined} /></span>
            {err.phone && <em role="alert">{err.phone}</em>}
          </label>
          <label className="afld"><span>Password</span>
            <span className="afld__box">
              <input name="pw" type={show ? 'text' : 'password'} placeholder="Choose a password" autoComplete="new-password" aria-invalid={err.pw ? 'true' : undefined} />
              <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
            </span>
            {err.pw ? <em role="alert">{err.pw}</em> : <small>At least 12 characters, with uppercase, lowercase and a number.</small>}
          </label>
          <label className="afld"><span>Confirm password</span>
            <span className="afld__box">
              <input name="pw2" type={show2 ? 'text' : 'password'} placeholder="Type the password again" autoComplete="new-password" aria-invalid={err.pw2 ? 'true' : undefined} />
              <button type="button" onClick={() => setShow2((s) => !s)} aria-pressed={show2}>{show2 ? 'Hide' : 'Show'}</button>
            </span>
            {err.pw2 && <em role="alert">{err.pw2}</em>}
          </label>
          <label className="check check--solid"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /><i /> I have read the terms of use and privacy notice, and I will keep my password safe.</label>
          {err.terms && <p className="afld__err" role="alert">{err.terms}</p>}
          <button className="btn btn--ink btn--wide" type="submit">Continue</button>
          <p className="auth__switch">Already have an account? <Link to="/signin">Sign in</Link></p>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={create} noValidate>
          <div className="auth__heading">
            <h1>About you</h1>
            <p>Councils need these details to find your civil record. They are only shared with an office when you make a request.</p>
          </div>
          <label className="afld"><span>Date of birth</span>
            <input name="dob" type="date" autoComplete="bday" aria-invalid={err.dob ? 'true' : undefined} />
            {err.dob && <em role="alert">{err.dob}</em>}
          </label>
          <label className="afld"><span>Place of birth</span>
            <input name="pob" placeholder="For example, Douala" aria-invalid={err.pob ? 'true' : undefined} />
            {err.pob && <em role="alert">{err.pob}</em>}
          </label>
          <label className="afld"><span>Gender</span>
            <select name="gender" defaultValue="" className="afld__select" aria-invalid={err.gender ? 'true' : undefined}>
              <option value="" disabled>Choose one</option>
              {GENDERS.map((g) => <option key={g}>{g}</option>)}
            </select>
            {err.gender && <em role="alert">{err.gender}</em>}
          </label>
          <label className="afld"><span>Region</span>
            <select name="region" defaultValue="" className="afld__select" aria-invalid={err.region ? 'true' : undefined}>
              <option value="" disabled>Choose your region</option>
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </select>
            {err.region && <em role="alert">{err.region}</em>}
          </label>
          <label className="afld"><span>Mother&apos;s name (optional)</span><input name="mother" autoComplete="off" /></label>
          <label className="afld"><span>Father&apos;s name (optional)</span><input name="father" autoComplete="off" /></label>
          {serverMsg && <p className="auth__msg" role="alert">{serverMsg}</p>}
          <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
          <button className="btn btn--line btn--wide" type="button" onClick={() => setStep(1)}>Back</button>
        </form>
      )}
    </AuthLayout>
  );
}
