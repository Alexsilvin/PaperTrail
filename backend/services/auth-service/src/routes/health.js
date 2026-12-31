export default async function healthRoutes(app, { pool }) {
  app.get("/health", async () => ({ status: "ok", service: "auth-service" }));
  app.get("/ready", async (_request, reply) => {
    try {
      await pool.query("SELECT 1");
      return { status: "ready", dependencies: ["postgres"] };
    } catch (error) {
      reply.code(503);
      return { status: "not_ready", dependencies: ["postgres"], detail: error.message };
    }
  });
}
