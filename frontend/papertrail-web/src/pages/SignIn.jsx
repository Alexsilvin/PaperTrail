import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import AuthCard, { Field } from './AuthCard.jsx';
import Icon from '../components/Icon.jsx';
import { api, getSession, saveSession } from '../api.js';

export default function SignIn() {
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { search } = useLocation();
  const submit = async (e) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const email = String(d.get('email')).trim();
    const password = String(d.get('pw'));
    if (!email || !password) return setMsg('Enter your email and password.');
    setMsg('');
    setBusy(true);
    try {
      saveSession(await api('/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }));
      navigate({ pathname: '/app', search }, { replace: true });
    } catch (error) {
      setMsg(error.message);
      setBusy(false);
    }
  };
  if (getSession()) return <Navigate to={{ pathname: '/app', search }} replace />;
  return (
    <AuthCard
      back="/"
      backLabel="Back to website"
      kicker="Citizen portal access"
      title="Sign in to your account"
      intro="Access your submitted applications, office-provided completion dates and relayed messages."
    >
      <form onSubmit={submit} noValidate className="ledger__form">
        <Field label="Email address" icon="mail">
          <input name="email" type="email" placeholder="name@example.com" autoComplete="username" />
        </Field>
        <Field
          label="Password"
          icon="lock"
          aside={(
            <>
              <button className="afld__link" type="button" onClick={() => setMsg('Online password reset is not available yet. Please contact us for help.')}>Forgot password?</button>
              <button className="afld__eye" type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label="Show password"><Icon name={show ? 'eyeOff' : 'eye'} size={18} /></button>
            </>
          )}
        >
          <input name="pw" type={show ? 'text' : 'password'} placeholder="Enter your portal password" autoComplete="current-password" />
        </Field>
        {msg && <p className="auth__msg" role="alert">{msg}</p>}
        <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in to portal'}</button>
      </form>
      <div className="auth__or"><i />or<i /></div>
      <button className="btn btn--line btn--wide ledger__google" type="button" disabled><Icon name="shield" size={18} /> Google sign-in is coming later</button>
      <div className="ledger__foot">
        <p>New citizen applicant? <Link to={{ pathname: '/signup', search }}>Create citizen account</Link></p>
        <small>Agents and office officers sign in here with the staff account their administrator gave them.</small>
      </div>
    </AuthCard>
  );
}
