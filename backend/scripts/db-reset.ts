import { createDirectPool } from "../src/db/pool.js";
import { isProduction } from "../src/config/env.js";

async function resetDatabase(): Promise<void> {
  if (isProduction) {
    throw new Error("db:reset is strictly forbidden when NODE_ENV=production.");
  }

  const directPool = createDirectPool();
  const client = await directPool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`
      TRUNCATE TABLE
        order_history_events,
        finished_goods_handovers,
        production_issues,
        quality_inspections,
        production_output_logs,
        daily_production_targets,
        order_operations,
        scm_material_requests,
        order_materials,
        production_orders,
        routing_steps,
        routing_masters,
        quality_parameter_masters,
        defect_reason_masters,
        downtime_reason_masters,
        work_centre_masters,
        operation_masters,
        shared_sales_orders,
        shared_bom_materials,
        shared_products,
        sessions
      RESTART IDENTITY CASCADE
    `);
    await client.query("COMMIT");
    console.info("Transactional and master tables truncated cleanly.");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await directPool.end();
  }
}

resetDatabase().catch((error: unknown) => {
  console.error("Database reset failed", error);
  process.exitCode = 1;
});
