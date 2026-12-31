import { publicUser } from "../lib/users.js";

export default async function accountRoutes(app, { authenticate }) {
  app.get("/v1/me", async (request) => ({ user: publicUser(await authenticate(request)) }));
}
