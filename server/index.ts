import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { lanAddresses, startApp } from "./app";

if (existsSync(".env")) process.loadEnvFile(".env");
const env = process.env;

const app = await startApp({
  port: Number(env.PORT ?? 3000),
  host: env.HOST ?? "0.0.0.0",
  dbPath: env.DATABASE_PATH ?? "data/office.db",
  clientDir: env.CLIENT_DIR ?? fileURLToPath(new URL("../client", import.meta.url)),
  publicUrl: env.PUBLIC_URL?.replace(/\/$/, "") || null,
  trustProxy: env.TRUST_PROXY === "1",
  timeScale: Number(env.TIME_SCALE ?? 1),
}).catch((error: NodeJS.ErrnoException) => {
  console.error(error.code === "EADDRINUSE"
    ? `\n  Port ${env.PORT ?? 3000} is already in use. Try: PORT=3001 npm start\n` : error);
  process.exit(1);
});

const lan = lanAddresses()[0];
console.log(`
  OFFICE AFTER DARK is open.

  This computer   http://localhost:${app.port}
  Phones          ${lan ? `http://${lan}:${app.port}  (same wifi)` : "no local network found"}
`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => { void app.close().then(() => process.exit(0)); });
}
