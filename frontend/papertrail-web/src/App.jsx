import { useEffect, useRef } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Home from './pages/Home.jsx';
import SignIn from './pages/SignIn.jsx';
import SignUp from './pages/SignUp.jsx';
import VerifyEmail from './pages/VerifyEmail.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Portal from './pages/Portal.jsx';

function ScrollManager() {
  const { pathname, hash, key, state } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        requestAnimationFrame(() => el.scrollIntoView());
        return;
      }
    }
    // On wide screens the application list and its detail sit side by side, so keep the list in place.
    if (state?.keepScroll && window.matchMedia('(min-width: 1101px)').matches) return;
    window.scrollTo(0, 0);
  }, [pathname, hash, key, state]);
  return null;
}

/** Once someone signs in, open the portal page they first asked for, or the portal's home. */
function PortalEntry() {
  const { user, ready } = useAuth();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const wasSignedOut = useRef(false);
  const wanted = useRef('/app');
  useEffect(() => {
    if (!ready) return;
    if (!user) {
      wasSignedOut.current = true;
      if (/^\/app(\/|$)/.test(pathname)) wanted.current = pathname + search;
    } else if (wasSignedOut.current) {
      wasSignedOut.current = false;
      navigate(wanted.current, { replace: true });
      wanted.current = '/app';
    }
  }, [user, ready, pathname, search, navigate]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollManager />
      <PortalEntry />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/app/*" element={<Portal />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  );
}
