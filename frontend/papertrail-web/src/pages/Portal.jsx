import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useMatch, useSearchParams } from 'react-router-dom';
import { SIGN_IN_PATH, api, clearSession, getSession, saveSession } from '../api.js';
import Icon from '../components/Icon.jsx';
import AccessHistory from '../portal/AccessHistory.jsx';
import Applications from '../portal/Applications.jsx';
import Dashboard from '../portal/Dashboard.jsx';
import { DraftApplication, NewApplication } from '../portal/Intake.jsx';
import Profile from '../portal/Profile.jsx';
import Services from '../portal/Services.jsx';
import StaffConsole from '../portal/StaffConsole.jsx';
import { SERVICE_FORMS } from '../portal/serviceForms.js';
import Wallet from '../portal/Wallet.jsx';
import '../portal.css';

export default function Portal() {
  const [searchParams] = useSearchParams();
  const { pathname } = useLocation();
  const [session, setSession] = useState(getSession);
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const token = session?.token;
  const user = session?.user;
  const isAgent = user?.role === 'agent' || user?.role === 'admin';

  /** Show a message on one page only; call it with no arguments to clear the message. */
  function tell(type, text, page = pathname) {
    setMessage(type ? { type, text, page } : null);
  }

  async function refresh() {
    try {
      const queue = user.role === 'citizen' ? '/v1/requests' : isAgent ? '/v1/agent/requests' : '/v1/office/requests';
      const [services, office, result] = await Promise.all([api('/v1/services'), api('/v1/offices'), api(queue, { token })]);
      setData({ services, offices: office.offices, requests: result.requests });
      setLoadError('');
    } catch (error) {
      setLoadError(error.message);
    }
  }

  useEffect(() => {
    if (!token) return undefined;
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => window.clearInterval(timer);
  }, [token, user?.role]);

  function updateUser(changed) {
    const next = { token, user: changed };
    saveSession(next);
    setSession(next);
  }

  function signOut() {
    clearSession();
    setSession(null);
    setData(null);
  }

  async function staffAction(path, method = 'POST', body = {}) {
    setBusy(true);
    tell();
    try {
      await api(path, { token, method, body: JSON.stringify(body) });
      await refresh();
      tell('success', 'Request updated.');
    } catch (error) {
      tell('error', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function relayOfficeUpdates(requestId) {
    setBusy(true);
    tell();
    try {
      const result = await api(`/v1/agent/requests/${requestId}/office-updates`, { token });
      const unrelayed = result.updates.filter((item) => !item.relayedAt);
      for (const update of unrelayed) {
        await api(`/v1/agent/requests/${requestId}/relay`, { token, method: 'POST', body: JSON.stringify({ officeUpdateId: update.id }) });
      }
      tell('success', unrelayed.length ? 'Office updates sent to the citizen.' : 'There are no new office updates to relay.');
    } catch (error) {
      tell('error', error.message);
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  if (!token || !user) return <Navigate to={{ pathname: SIGN_IN_PATH, search: searchParams.toString() }} replace />;

  // Open the service the citizen picked on the public site.
  const chosen = searchParams.get('service');
  if (user.role === 'citizen' && chosen) return <Navigate to={SERVICE_FORMS[chosen] ? `/app/services/${chosen}` : '/app/services'} replace />;

  const alert = loadError ? { type: 'error', text: loadError } : message?.page === pathname ? message : null;
  const shared = { user, token, refresh, tell, updateUser, ...data };
  const waiting = user.role === 'citizen' ? (data?.requests || []).filter((request) => request.status === 'requires_information').length : 0;

  return (
    <div className="portal">
      <a className="skip" href="#main">Skip to content</a>
      <div className="app-shell">
        <header className="topbar">
          <Link className="brand" to="/app" aria-label="PaperTrail, portal home"><span className="brand__mark" aria-hidden="true">PT</span><span className="brand__word">PaperTrail</span></Link>
          <div className="account">
            {user.role === 'citizen' && <Link className="bell" to="/app/applications" aria-label={waiting ? `${waiting} application${waiting > 1 ? 's' : ''} waiting for your reply` : 'My applications, nothing waiting for you'}><Icon name="bell" size={20} />{waiting > 0 && <i />}</Link>}
            <div className="account__who"><strong>{user.fullName}</strong><small>{user.role === 'citizen' ? user.email : `${user.role}${user.officeCode ? ` · ${user.officeCode}` : ''}`}</small></div>
            <button className="quiet" onClick={signOut}>Sign out</button>
          </div>
        </header>
        <div aria-live="polite">{alert && <div className={`message ${alert.type}`} role={alert.type === 'error' ? 'alert' : undefined}>{alert.text}</div>}</div>

        {user.role !== 'citizen' ? (
          <main id="main"><StaffConsole user={user} queue={data?.requests || []} offices={data?.offices || []} token={token} busy={busy} onRefresh={refresh} onAction={staffAction} onRelay={relayOfficeUpdates} /></main>
        ) : (
          <div className="desk">
            <SideNav count={data?.requests.length || 0} />
            <main id="main" className="desk__main">
              {!data ? <p className="loading">{loadError ? 'Your applications could not be loaded. Trying again shortly.' : 'Loading…'}</p> : (
                <Routes>
                  <Route index element={<Dashboard {...shared} />} />
                  <Route path="services" element={<Services {...shared} />} />
                  <Route path="services/:code" element={<Keyed page={NewApplication} {...shared} />} />
                  <Route path="drafts/:id" element={<Keyed page={DraftApplication} {...shared} />} />
                  <Route path="applications" element={<Applications {...shared} />} />
                  <Route path="applications/:id" element={<Applications {...shared} />} />
                  <Route path="wallet" element={<Wallet {...shared} />} />
                  <Route path="access" element={<AccessHistory {...shared} />} />
                  <Route path="profile" element={<Profile {...shared} />} />
                  <Route path="*" element={<Navigate to="/app" replace />} />
                </Routes>
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}

/** A fresh form for each address, so answers and files never carry over. */
function Keyed({ page: Page, ...props }) {
  const { pathname } = useLocation();
  return <Page key={pathname} {...props} />;
}

/** The side note for each section, by the part of the address after /app/. */
const UPLOAD_NOTE = ['Uploads', 'PDF, JPG or PNG, up to 12 MB each. Files are stored privately.'];
const NOTES = {
  dashboard: ['Notifications', 'Updates appear here. SMS and email are not available yet.'],
  services: UPLOAD_NOTE,
  drafts: UPLOAD_NOTE,
  applications: ['Office dates', 'Dates given by an office are estimates, not guarantees.'],
  wallet: ['Issued documents', 'Only a document signed by the office is official. Files you uploaded are kept with each application.'],
  access: ['Your privacy', 'Staff names are not shown. You see their role and office.'],
  profile: ['About this record', 'You entered these details yourself. No office has checked them.'],
};

function SideNav({ count }) {
  const { pathname } = useLocation();
  const service = useMatch('/app/services/:code')?.params.code;
  const inDraft = pathname.startsWith('/app/drafts/');
  const note = SERVICE_FORMS[service]
    ? ['Competent authority', SERVICE_FORMS[service].authority]
    : NOTES[pathname.split('/')[2]] || NOTES.dashboard;
  const links = [
    { to: '/app', label: 'Dashboard', icon: 'grid', end: true },
    { to: '/app/services', label: 'Services', icon: 'file' },
    { to: '/app/applications', label: 'My applications', icon: 'brief', count, on: inDraft },
    { to: '/app/wallet', label: 'Wallet', icon: 'wallet' },
    { to: '/app/access', label: 'Access history', icon: 'eye' },
    { to: '/app/profile', label: 'Profile', icon: 'user' },
  ];
  return (
    <aside className="sidenav">
      <nav aria-label="Citizen portal">
        {links.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive || link.on ? 'is-on' : '')}>
            <Icon name={link.icon} size={19} /><span>{link.label}</span>{link.count > 0 && <b>{link.count}</b>}
          </NavLink>
        ))}
      </nav>
      <p><strong>{note[0]}</strong>{note[1]}</p>
    </aside>
  );
}
