import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
import { api } from '../api.js';

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState(1);
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const sendCode = async (e) => {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get('email')).trim().toLowerCase();
    if (!emailRe.test(value)) return setMsg('Enter the email address you signed up with.');
    setBusy(true);
    setMsg('');
    try {
      await api.forgotPassword(value);
      setEmail(value);
      setStep(2);
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const code = String(d.get('code')).trim();
    const pw = String(d.get('pw'));
    if (!/^\d{6}$/.test(code)) return setMsg('Enter the 6 digits from the email.');
    if (pw.length < 12 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) return setMsg('Use at least 12 characters with uppercase, lowercase and a number.');
    if (pw !== String(d.get('pw2'))) return setMsg('The two passwords do not match.');
    setBusy(true);
    setMsg('');
    try {
      await api.resetPassword(email, code, pw);
      navigate('/signin', { replace: true, state: { notice: 'Your password was changed. Sign in with the new one.' } });
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout photo="hall.jpg" photoAlt="A council hall" photoCaption="Photo: council hall" cardTitle="Back in a minute." cardText="We email a 6-digit code. It works for 10 minutes.">
      {step === 1 ? (
        <form onSubmit={sendCode} noValidate className="roomy">
          <div className="auth__heading">
            <h1>Reset your password</h1>
            <p>Enter your email address and we will send you a code to choose a new password.</p>
          </div>
          <label className="afld"><span>Email address</span>
            <input name="email" type="email" placeholder="name@example.com" autoComplete="email" />
          </label>
          {msg && <p className="auth__msg" role="alert">{msg}</p>}
          <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send me a code'}</button>
          <p className="auth__switch"><Link to="/signin">Back to sign in</Link></p>
        </form>
      ) : (
        <form onSubmit={reset} noValidate>
          <div className="auth__heading">
            <h1>Choose a new password</h1>
            <p>If an account exists for <strong>{email}</strong>, a code is on its way. Look in your spam folder too.</p>
          </div>
          <label className="afld"><span>6-digit code</span>
            <input name="code" inputMode="numeric" maxLength={6} placeholder="000000" autoComplete="one-time-code" />
          </label>
          <label className="afld"><span>New password</span>
            <span className="afld__box">
              <input name="pw" type={show ? 'text' : 'password'} placeholder="At least 12 characters" autoComplete="new-password" />
              <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
            </span>
          </label>
          <label className="afld"><span>Confirm new password</span>
            <input name="pw2" type={show ? 'text' : 'password'} placeholder="Type it again" autoComplete="new-password" />
          </label>
          {msg && <p className="auth__msg" role="alert">{msg}</p>}
          <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
          <button className="btn btn--line btn--wide" type="button" onClick={() => { setStep(1); setMsg(''); }}>Use a different email</button>
        </form>
      )}
    </AuthLayout>
  );
}
