import { app } from "./app.js";
import { env } from "./config/env.js";
import { pingDatabase, pool } from "./db/pool.js";
import { logger } from "./utils/logger.js";

async function startServer(): Promise<void> {
  try {
    await pingDatabase();
    logger.info("PostgreSQL connection verified");
  } catch (error) {
    logger.error({ err: error }, "Failed to connect to PostgreSQL on startup");
    process.exit(1);
  }

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, "TalentEdge Production API listening");
  });

  let shuttingDown = false;

  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "Graceful shutdown initiated");

    const forceExit = setTimeout(() => {
      logger.error("Graceful shutdown timed out; forcing exit");
      process.exit(1);
    }, 10_000);
    forceExit.unref();

    server.close(async (error) => {
      try {
        await pool.end();
        if (error) throw error;
        process.exitCode = 0;
      } catch (shutdownError) {
        logger.error({ err: shutdownError }, "Error during shutdown");
        process.exitCode = 1;
      } finally {
        clearTimeout(forceExit);
      }
    });
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

void startServer();
