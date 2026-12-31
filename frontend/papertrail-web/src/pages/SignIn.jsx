import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from './AuthLayout.jsx';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function SignIn() {
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const { accept } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();

  const submit = async (e) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const email = String(d.get('id')).trim().toLowerCase();
    const password = String(d.get('pw'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) return setMsg('Enter your email address and your password.');
    setBusy(true);
    setMsg('');
    try {
      accept(await api.login(email, password));
      navigate('/');
    } catch (err) {
      if (err.code === 'EMAIL_NOT_VERIFIED') navigate('/verify-email', { state: { email, resent: true } });
      else setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout photo="hall.jpg" photoAlt="A council hall" photoCaption="Photo: council hall" cardTitle="Pick up where you left off." cardText="Track a request, open your wallet or verify a document.">
      <form onSubmit={submit} noValidate className="roomy">
        <div className="auth__heading">
          <h1>Sign in</h1>
          <p>Welcome back. Follow your requests, open your documents or verify a copy.</p>
        </div>
        <label className="afld"><span>Email address</span>
          <input name="id" type="email" placeholder="name@example.com" autoComplete="username" />
        </label>
        <label className="afld"><span>Password</span>
          <span className="afld__box">
            <input name="pw" type={show ? 'text' : 'password'} placeholder="Your password" autoComplete="current-password" />
            <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
          </span>
        </label>
        <div className="auth__options"><span /><Link to="/forgot-password">Forgot password?</Link></div>
        <button className="btn btn--ink btn--wide" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        {state?.notice && !msg && <p className="auth__msg" role="status">{state.notice}</p>}
        {msg && <p className="auth__msg" role="alert">{msg}</p>}
        <p className="auth__switch">New to PaperTrail? <Link to="/signup">Create an account</Link></p>
      </form>
    </AuthLayout>
  );
}
