# PaperTrail public website (v2, council / linen)

React 18 + Vite 5 + react-router. Routes: `/`, `/signin`, `/signup`.

    npm install
    npm run dev       # development
    npm run build     # output in dist/


## Motion
Only three things move: scroll reveal (fade and lift), signatures being written left to right, and stamps landing. All are off or static under `prefers-reduced-motion`.

## Notes
- Uses `BrowserRouter`: configure the host to fall back to `index.html`.
- Forms (sign in, sign up, contact, verify) are demos with no backend. Verify accepts `PT-2026-004871` (valid) and `PT-2026-004790` (revoked).
- Four co-founder names and photos, and the contact details, are placeholders.

## Citizen portal
- `/app` is for signed-in citizens, agents and offices. Citizens have `/app/services`, `/app/services/:code`, `/app/drafts/:id`, `/app/applications`, `/app/applications/:id`, `/app/wallet`, `/app/access` and `/app/profile`.
- Accounts come from `/signin`, `/signup` and `src/auth.jsx`; the portal has no sign-in of its own. After signing in, people go to `/app`, or to the portal page they first asked for (`PortalEntry` in `src/App.jsx`). `src/portal/client.js` sends the portal's requests and renews the session.
- The questions on each application form are in `src/portal/serviceForms.js`. Document checklists come from the API.
- The API does not issue documents yet. The wallet lists approved applications, and its sample documents in `src/portal/sampleDocuments.js` are only for showing the design.
- Identity details on the profile are locked while an application is being processed; phone and region are not.
