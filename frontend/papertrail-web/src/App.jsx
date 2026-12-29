import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Home from './pages/Home.jsx';
import SignIn from './pages/SignIn.jsx';
import SignUp from './pages/SignUp.jsx';
import Portal from './pages/Portal.jsx';
import PortalSignIn from './portal/SignIn.jsx';
import PortalSignUp from './portal/SignUp.jsx';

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

export default function App() {
  return (
    <>
      <ScrollManager />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/app/signin" element={<PortalSignIn />} />
        <Route path="/app/signup" element={<PortalSignUp />} />
        <Route path="/app/*" element={<Portal />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  );
}
