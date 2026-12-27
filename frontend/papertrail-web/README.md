# PaperTrail public website (v2, council / linen)

React 18 + Vite 5 + react-router. Routes: `/`, `/signin`, `/signup`, and `/app` for signed-in citizens, agents and offices. Citizens also have `/app/services`, `/app/services/:code`, `/app/drafts/:id`, `/app/applications`, `/app/applications/:id`, `/app/wallet`, `/app/access` and `/app/profile`.

    npm install
    npm run dev       # development
    npm run build     # output in dist/


## Motion
Only three things move: scroll reveal (fade and lift), signatures being written left to right, and stamps landing. All are off or static under `prefers-reduced-motion`.

## Notes
- Uses `BrowserRouter`: configure the host to fall back to `index.html`.
- Sign in, sign up, the service list and `/app` use the API. The dev server runs on port 3000 and proxies `/v1` to port 8080.
- The questions on each application form are in `src/portal/serviceForms.js`. Agents and offices see the answers with the same labels. Document checklists come from the API.
- The API does not issue documents yet. The wallet lists approved applications, and its sample documents in `src/portal/sampleDocuments.js` are only for showing the design.
- Drafts can be edited until they are submitted. Identity details on the profile are locked while an application is being processed; phone and region are not.
- Contact and verify are demos with no backend. Verify accepts `PT-2026-004871` (valid) and `PT-2026-004790` (revoked).
- Four co-founder names and photos, and the contact details, are placeholders.
