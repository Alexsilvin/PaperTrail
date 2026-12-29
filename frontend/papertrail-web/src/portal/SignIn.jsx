import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, getSession, saveSession } from '../api.js';
import AuthLayout from '../pages/AuthLayout.jsx';

/**
 * Portal sign-in for testing with the API. The public pages in src/pages are the real design;
 * remove this page once they connect to accounts, and update SIGN_IN_PATH in api.js.
 */
export default function SignIn() {
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const { search } = useLocation();
  const submit = async (e) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const email = String(d.get('id')).trim();
    const password = String(d.get('pw'));
    if (!email || !password) return setMsg('Enter your email and password.');
    setMsg('');
    setBusy(true);
    try {
      saveSession(await api('/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }), d.has('keep'));
      navigate({ pathname: '/app', search }, { replace: true });
    } catch (error) {
      setMsg(error.message);
      setBusy(false);
    }
  };
  if (getSession()) return <Navigate to={{ pathname: '/app', search }} replace />;
  return (
    <AuthLayout photo="hall.jpg" photoAlt="A council hall" photoCaption="Photo: council hall" cardTitle="Pick up where you left off." cardText="Track a request, open your wallet or verify a document.">
      <form onSubmit={submit} noValidate className="roomy portal-auth">
        <div className="auth__heading">
          <h1>Sign in</h1>
          <p>Welcome back. Follow your requests, open your documents or verify a copy.</p>
        </div>
        <label className="afld"><span>Email</span>
          <input name="id" type="email" placeholder="name@example.com" autoComplete="username" />
        </label>
        <label className="afld"><span>Password</span>
          <span className="afld__box">
            <input name="pw" type={show ? 'text' : 'password'} placeholder="Your password" autoComplete="current-password" />
            <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
          </span>
        </label>
        <div className="auth__options">
          <label className="check"><input name="keep" type="checkbox" /><i /> Keep me signed in</label>
          <button type="button" onClick={() => setMsg('Password reset is not available yet. Please contact us for help.')}>Forgot password?</button>
        </div>
        <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="auth__or"><i />or<i /></div>
        <button className="btn btn--line btn--wide" type="button" onClick={() => setMsg('Sign-in by SMS is not available yet. Use your email and password.')}>Send me a code by SMS</button>
        {msg && <p className="auth__msg" role="status">{msg}</p>}
        <p className="auth__switch">New to PaperTrail? <Link to={{ pathname: '/app/signup', search }}>Create an account</Link></p>
      </form>
    </AuthLayout>
  );
}
