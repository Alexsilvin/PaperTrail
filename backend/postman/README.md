# Testing the API with Postman

1. Start the backend only (no website needed):
   ```
   docker compose --env-file .env -f infra/docker/compose.yaml up --build postgres auth-service api-gateway
   ```
2. In Postman choose **Import** and select `PaperTrail.postman_collection.json`.
3. Open the collection's **Variables** tab. Change `email` to an address you can read (the code is emailed there).
4. Run the folders in order. **Register** sends a code. Paste it into the `code` variable, then run **Verify email**. Tokens are saved automatically and used by the requests that need a sign-in.

| Address | Service |
|---|---|
| `http://localhost:8080` | API gateway. Use this for everything. |
| `http://localhost:8081` | Auth service, direct (health checks, or to test auth on its own) |

Without Gmail configured, the code appears in the auth-service log: `docker compose -f infra/docker/compose.yaml logs auth-service`.
