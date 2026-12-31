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
- `/app/signin` and `/app/signup` are the portal's own test pages. They and the rest of `/app` use the API. When the public sign-in page connects to accounts, set `SIGN_IN_PATH` in `src/api.js` to `/signin` and remove the test pages. The dev server runs on port 3000 and proxies `/v1` to port 8080. SMS codes and password reset are not available yet.
- The questions on each application form are in `src/portal/serviceForms.js`. Document checklists come from the API.
- The API does not issue documents yet. The wallet lists approved applications, and its sample documents in `src/portal/sampleDocuments.js` are only for showing the design.
- Identity details on the profile are locked while an application is being processed; phone and region are not.
