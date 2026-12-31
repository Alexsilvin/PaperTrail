import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function VerifyEmail() {
  const { state } = useLocation();
  const email = state?.email;
  const navigate = useNavigate();
  const { accept } = useAuth();
  const [err, setErr] = useState('');
  const [info, setInfo] = useState(state?.resent ? 'Your email is not verified yet. We sent you a new code.' : '');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(state?.resent ? 60 : 0);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!email) return <Navigate to="/signup" replace />;

  const submit = async (e) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code')).trim();
    if (!/^\d{6}$/.test(code)) return setErr('Enter the 6 digits from the email.');
    setBusy(true);
    setErr('');
    try {
      accept(await api.verifyEmail(email, code));
      navigate('/', { replace: true });
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setErr('');
    try {
      await api.resendCode(email);
      setInfo('If the address is waiting for verification, a new code is on its way.');
      setWait(60);
    } catch (ex) {
      setErr(ex.message);
    }
  };

  return (
    <AuthLayout photo="desk.jpg" photoAlt="A registrar stamping a certificate" photoCaption="Photo: stamping a certificate" cardTitle="Check your inbox." cardText="The code is valid for 10 minutes. Look in your spam folder if you cannot see it.">
      <div className="steps">
        <span>Step 3 of 3 · Confirm your email</span>
        <div><i className="on" /><i className="on" /><i className="on" /></div>
      </div>
      <form onSubmit={submit} noValidate>
        <div className="auth__heading">
          <h1>Confirm your email</h1>
          <p>We sent a 6-digit code to <strong>{email}</strong>.</p>
        </div>
        <label className="afld"><span>6-digit code</span>
          <input name="code" inputMode="numeric" maxLength={6} placeholder="000000" autoComplete="one-time-code" aria-invalid={err ? 'true' : undefined} />
        </label>
        {err && <p className="auth__msg" role="alert">{err}</p>}
        {!err && info && <p className="auth__msg" role="status">{info}</p>}
        <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Confirm'}</button>
        <button className="btn btn--line btn--wide" type="button" onClick={resend} disabled={wait > 0}>{wait > 0 ? `Send a new code in ${wait}s` : 'Send me a new code'}</button>
        <p className="auth__switch">Wrong address? <Link to="/signup">Start again</Link></p>
      </form>
    </AuthLayout>
  );
}
