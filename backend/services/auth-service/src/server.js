import { buildApp } from "./app.js";
import { bootstrapAdmin, createPool, migrate } from "./db.js";

const pool = createPool();
await migrate(pool);
await bootstrapAdmin(pool);
const app = await buildApp({ pool });
await app.listen({ port: Number(process.env.PORT || 8081), host: "0.0.0.0" });
