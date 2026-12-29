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
