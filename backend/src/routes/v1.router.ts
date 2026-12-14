import { Router } from "express";
import { env } from "../config/env.js";
import { docsRouter } from "../docs/openapi.js";
import { authRouter } from "../features/auth/auth.routes.js";
import { dashboardRouter } from "../features/dashboard/dashboard.routes.js";
import { executionRouter } from "../features/execution/execution.routes.js";
import { handoverRouter } from "../features/handover/handover.routes.js";
import { issuesRouter } from "../features/issues/issues.routes.js";
import { mastersRouter } from "../features/masters/masters.routes.js";
import { ordersRouter } from "../features/orders/orders.routes.js";
import { qualityRouter } from "../features/quality/quality.routes.js";
import { referencesRouter } from "../features/references/references.routes.js";
import { reportsRouter } from "../features/reports/reports.routes.js";
import { salesOrdersRouter } from "../features/sales-orders/sales-orders.routes.js";

export const v1Router = Router();

if (env.ENABLE_API_DOCS) {
  v1Router.use(docsRouter);
}
v1Router.use("/auth", authRouter);
v1Router.use("/dashboard", dashboardRouter);
v1Router.use("/references", referencesRouter);
v1Router.use("/sales-orders", salesOrdersRouter);
v1Router.use("/orders", ordersRouter);
v1Router.use("/execution", executionRouter);
v1Router.use("/quality", qualityRouter);
v1Router.use("/issues", issuesRouter);
v1Router.use("/handover", handoverRouter);
v1Router.use("/masters", mastersRouter);
v1Router.use("/reports", reportsRouter);
