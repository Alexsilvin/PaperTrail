import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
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
    <AuthLayout photo="hall.jpg" photoAlt="A council hall" photoCaption="Photo: council hall" cardTitle="Pick up where you left off." cardText="Track a request, open your wallet or verify a document.">
      <form onSubmit={submit} noValidate className="roomy">
        <div className="auth__heading">
          <h1>Sign in</h1>
          <p>Welcome back. Follow your requests, open your documents or verify a copy.</p>
        </div>
        <label className="afld"><span>Email address</span>
          <input name="email" type="email" placeholder="name@example.com" autoComplete="username" />
        </label>
        <label className="afld"><span>Password</span>
          <span className="afld__box">
            <input name="pw" type={show ? 'text' : 'password'} placeholder="Your password" autoComplete="current-password" />
            <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
          </span>
        </label>
        <div className="auth__options">
          <label className="check"><input type="checkbox" /><i /> Keep me signed in</label>
          <a href="#forgot">Forgot password?</a>
        </div>
        <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="auth__or"><i />or<i /></div>
        <button className="btn btn--line btn--wide" type="button">Send me a code by SMS</button>
        {msg && <p className="auth__msg" role="status">{msg}</p>}
        <p className="auth__switch">New to PaperTrail? <Link to={{ pathname: '/signup', search }}>Create an account</Link></p>
      </form>
    </AuthLayout>
  );
}
