import { pool } from "../../db/pool.js";
import { withTransaction } from "../../db/transaction.js";
import { NotFoundError, UnprocessableEntityError } from "../../errors/app-error.js";
import type {
  DefectReasonMaster,
  DowntimeReasonMaster,
  MasterStatus,
  OperationMaster,
  QualityParameterMaster,
  RoutingMaster,
  RoutingStep,
  WorkCentreMaster,
} from "../../types/domain.js";
import type {
  DefectReasonMasterInput,
  DowntimeReasonMasterInput,
  MasterTypeKey,
  OperationMasterInput,
  QualityParameterMasterInput,
  RoutingMasterInput,
  WorkCentreMasterInput,
} from "./masters.validation.js";

const MASTER_TABLE_MAP: Record<MasterTypeKey, string> = {
  operations: "operation_masters",
  workCentres: "work_centre_masters",
  routings: "routing_masters",
  qualityParameters: "quality_parameter_masters",
  defectReasons: "defect_reason_masters",
  downtimeReasons: "downtime_reason_masters",
};

export async function listOperationMasters(activeOnly = false): Promise<OperationMaster[]> {
  const result = await pool.query<OperationMaster>(
    `SELECT id, code, name, description, status
     FROM operation_masters
     ${activeOnly ? "WHERE status = 'Active'" : ""}
     ORDER BY created_at DESC, code ASC`,
  );
  return result.rows;
}

export async function upsertOperationMaster(
  input: OperationMasterInput,
  userId: string,
  id?: string,
): Promise<OperationMaster> {
  if (id) {
    const result = await pool.query<OperationMaster>(
      `UPDATE operation_masters
       SET code = $2, name = $3, description = $4, status = $5, updated_by = $6
       WHERE id = $1
       RETURNING id, code, name, description, status`,
      [id, input.code, input.name, input.description, input.status, userId],
    );
    const updated = result.rows[0];
    if (!updated) throw new NotFoundError("Operation Master not found.");
    return updated;
  }

  const result = await pool.query<OperationMaster>(
    `INSERT INTO operation_masters (code, name, description, status, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $5)
     RETURNING id, code, name, description, status`,
    [input.code, input.name, input.description, input.status, userId],
  );
  return result.rows[0]!;
}

export async function listWorkCentreMasters(activeOnly = false): Promise<WorkCentreMaster[]> {
  const result = await pool.query<WorkCentreMaster>(
    `SELECT id, code, name, location, description, status
     FROM work_centre_masters
     ${activeOnly ? "WHERE status = 'Active'" : ""}
     ORDER BY created_at DESC, code ASC`,
  );
  return result.rows;
}

export async function upsertWorkCentreMaster(
  input: WorkCentreMasterInput,
  userId: string,
  id?: string,
): Promise<WorkCentreMaster> {
  if (id) {
    const result = await pool.query<WorkCentreMaster>(
      `UPDATE work_centre_masters
       SET code = $2, name = $3, location = $4, description = $5, status = $6, updated_by = $7
       WHERE id = $1
       RETURNING id, code, name, location, description, status`,
      [id, input.code, input.name, input.location, input.description, input.status, userId],
    );
    const updated = result.rows[0];
    if (!updated) throw new NotFoundError("Work Centre Master not found.");
    return updated;
  }

  const result = await pool.query<WorkCentreMaster>(
    `INSERT INTO work_centre_masters (code, name, location, description, status, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $6)
     RETURNING id, code, name, location, description, status`,
    [input.code, input.name, input.location, input.description, input.status, userId],
  );
  return result.rows[0]!;
}

export async function listRoutingMasters(activeOnly = false): Promise<RoutingMaster[]> {
  const routingsRes = await pool.query<{
    id: string;
    code: string;
    product_code: string;
    product_name: string;
    name: string;
    status: MasterStatus;
  }>(
    `SELECT rm.id, rm.code, rm.product_code, sp.product_name, rm.name, rm.status
     FROM routing_masters rm
     JOIN shared_products sp ON sp.product_code = rm.product_code
     ${activeOnly ? "WHERE rm.status = 'Active'" : ""}
     ORDER BY rm.created_at DESC, rm.code ASC`,
  );

  if (routingsRes.rows.length === 0) return [];

  const stepsRes = await pool.query<{
    routing_id: string;
    sequence: number;
    operation_code: string;
    operation_name: string;
    work_centre_code: string;
    work_centre_name: string;
  }>(
    `SELECT
       rs.routing_id,
       rs.sequence,
       om.code AS operation_code,
       om.name AS operation_name,
       wc.code AS work_centre_code,
       wc.name AS work_centre_name
     FROM routing_steps rs
     JOIN operation_masters om ON om.id = rs.operation_id
     JOIN work_centre_masters wc ON wc.id = rs.work_centre_id
     WHERE rs.routing_id = ANY($1::uuid[])
     ORDER BY rs.sequence ASC`,
    [routingsRes.rows.map((r) => r.id)],
  );

  const stepsByRouting = new Map<string, RoutingStep[]>();
  for (const s of stepsRes.rows) {
    const arr = stepsByRouting.get(s.routing_id) ?? [];
    arr.push({
      sequence: s.sequence,
      operationCode: s.operation_code,
      operationName: s.operation_name,
      workCentreCode: s.work_centre_code,
      workCentreName: s.work_centre_name,
    });
    stepsByRouting.set(s.routing_id, arr);
  }

  return routingsRes.rows.map((r) => ({
    id: r.id,
    code: r.code,
    productCode: r.product_code,
    productName: r.product_name,
    name: r.name,
    steps: stepsByRouting.get(r.id) ?? [],
    status: r.status,
  }));
}

export async function upsertRoutingMaster(
  input: RoutingMasterInput,
  userId: string,
  id?: string,
): Promise<RoutingMaster> {
  return withTransaction(async (client) => {
    const prodRes = await client.query<{ product_code: string; product_name: string }>(
      "SELECT product_code, product_name FROM shared_products WHERE product_code = $1 AND is_active = TRUE",
      [input.productCode],
    );
    const product = prodRes.rows[0];
    if (!product) {
      throw new UnprocessableEntityError(
        `Shared ERP Product '${input.productCode}' was not found or is inactive.`,
      );
    }

    const opCodes = [...new Set(input.steps.map((s) => s.operationCode))];
    const wcCodes = [...new Set(input.steps.map((s) => s.workCentreCode))];

    const [opsRes, wcsRes] = await Promise.all([
      client.query<{ id: string; code: string; name: string }>(
        "SELECT id, code, name FROM operation_masters WHERE code = ANY($1::text[])",
        [opCodes],
      ),
      client.query<{ id: string; code: string; name: string }>(
        "SELECT id, code, name FROM work_centre_masters WHERE code = ANY($1::text[])",
        [wcCodes],
      ),
    ]);

    const opMap = new Map(opsRes.rows.map((o) => [o.code, o]));
    const wcMap = new Map(wcsRes.rows.map((w) => [w.code, w]));

    const resolvedSteps: Array<{
      sequence: number;
      op: { id: string; code: string; name: string };
      wc: { id: string; code: string; name: string };
    }> = [];

    for (let idx = 0; idx < input.steps.length; idx++) {
      const step = input.steps[idx]!;
      const op = opMap.get(step.operationCode);
      if (!op) {
        throw new UnprocessableEntityError(`Operation Master '${step.operationCode}' does not exist.`);
      }
      const wc = wcMap.get(step.workCentreCode);
      if (!wc) {
        throw new UnprocessableEntityError(`Work Centre Master '${step.workCentreCode}' does not exist.`);
      }
      resolvedSteps.push({
        sequence: (idx + 1) * 10,
        op,
        wc,
      });
    }

    let routingId = id;
    if (routingId) {
      const updated = await client.query<{ id: string }>(
        `UPDATE routing_masters
         SET code = $2, product_code = $3, name = $4, status = $5, updated_by = $6
         WHERE id = $1
         RETURNING id`,
        [routingId, input.code, input.productCode, input.name, input.status, userId],
      );
      if (!updated.rowCount) {
        throw new NotFoundError("Routing Master not found.");
      }
      await client.query("DELETE FROM routing_steps WHERE routing_id = $1", [routingId]);
    } else {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO routing_masters (code, product_code, name, status, created_by, updated_by)
         VALUES ($1, $2, $3, $4, $5, $5)
         RETURNING id`,
        [input.code, input.productCode, input.name, input.status, userId],
      );
      routingId = inserted.rows[0]!.id;
    }

    for (const st of resolvedSteps) {
      await client.query(
        `INSERT INTO routing_steps (routing_id, sequence, operation_id, work_centre_id)
         VALUES ($1, $2, $3, $4)`,
        [routingId, st.sequence, st.op.id, st.wc.id],
      );
    }

    return {
      id: routingId,
      code: input.code,
      productCode: product.product_code,
      productName: product.product_name,
      name: input.name,
      status: input.status,
      steps: resolvedSteps.map((st) => ({
        sequence: st.sequence,
        operationCode: st.op.code,
        operationName: st.op.name,
        workCentreCode: st.wc.code,
        workCentreName: st.wc.name,
      })),
    };
  });
}

export async function listQualityParameterMasters(
  activeOnly = false,
): Promise<QualityParameterMaster[]> {
  const result = await pool.query<{
    id: string;
    code: string;
    name: string;
    applicable_to: string;
    inspection_criteria: string;
    acceptance_criteria: string;
    status: MasterStatus;
  }>(
    `SELECT id, code, name, applicable_to, inspection_criteria, acceptance_criteria, status
     FROM quality_parameter_masters
     ${activeOnly ? "WHERE status = 'Active'" : ""}
     ORDER BY created_at DESC, code ASC`,
  );

  return result.rows.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    applicableTo: r.applicable_to,
    inspectionCriteria: r.inspection_criteria,
    acceptanceCriteria: r.acceptance_criteria,
    status: r.status,
  }));
}

export async function upsertQualityParameterMaster(
  input: QualityParameterMasterInput,
  userId: string,
  id?: string,
): Promise<QualityParameterMaster> {
  const mapRow = (r: {
    id: string;
    code: string;
    name: string;
    applicable_to: string;
    inspection_criteria: string;
    acceptance_criteria: string;
    status: MasterStatus;
  }): QualityParameterMaster => ({
    id: r.id,
    code: r.code,
    name: r.name,
    applicableTo: r.applicable_to,
    inspectionCriteria: r.inspection_criteria,
    acceptanceCriteria: r.acceptance_criteria,
    status: r.status,
  });

  if (id) {
    const result = await pool.query<Parameters<typeof mapRow>[0]>(
      `UPDATE quality_parameter_masters
       SET code = $2, name = $3, applicable_to = $4, inspection_criteria = $5,
           acceptance_criteria = $6, status = $7, updated_by = $8
       WHERE id = $1
       RETURNING id, code, name, applicable_to, inspection_criteria, acceptance_criteria, status`,
      [
        id,
        input.code,
        input.name,
        input.applicableTo,
        input.inspectionCriteria,
        input.acceptanceCriteria,
        input.status,
        userId,
      ],
    );
    const updated = result.rows[0];
    if (!updated) throw new NotFoundError("Quality Parameter Master not found.");
    return mapRow(updated);
  }

  const result = await pool.query<Parameters<typeof mapRow>[0]>(
    `INSERT INTO quality_parameter_masters (
       code, name, applicable_to, inspection_criteria, acceptance_criteria, status, created_by, updated_by
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
     RETURNING id, code, name, applicable_to, inspection_criteria, acceptance_criteria, status`,
    [
      input.code,
      input.name,
      input.applicableTo,
      input.inspectionCriteria,
      input.acceptanceCriteria,
      input.status,
      userId,
    ],
  );
  return mapRow(result.rows[0]!);
}

export async function listDefectReasonMasters(activeOnly = false): Promise<DefectReasonMaster[]> {
  const result = await pool.query<DefectReasonMaster>(
    `SELECT id, code, name, description, status
     FROM defect_reason_masters
     ${activeOnly ? "WHERE status = 'Active'" : ""}
     ORDER BY created_at DESC, code ASC`,
  );
  return result.rows;
}

export async function upsertDefectReasonMaster(
  input: DefectReasonMasterInput,
  userId: string,
  id?: string,
): Promise<DefectReasonMaster> {
  if (id) {
    const result = await pool.query<DefectReasonMaster>(
      `UPDATE defect_reason_masters
       SET code = $2, name = $3, description = $4, status = $5, updated_by = $6
       WHERE id = $1
       RETURNING id, code, name, description, status`,
      [id, input.code, input.name, input.description, input.status, userId],
    );
    const updated = result.rows[0];
    if (!updated) throw new NotFoundError("Defect Reason Master not found.");
    return updated;
  }

  const result = await pool.query<DefectReasonMaster>(
    `INSERT INTO defect_reason_masters (code, name, description, status, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $5)
     RETURNING id, code, name, description, status`,
    [input.code, input.name, input.description, input.status, userId],
  );
  return result.rows[0]!;
}

export async function listDowntimeReasonMasters(activeOnly = false): Promise<DowntimeReasonMaster[]> {
  const result = await pool.query<DowntimeReasonMaster>(
    `SELECT id, code, name, category, description, status
     FROM downtime_reason_masters
     ${activeOnly ? "WHERE status = 'Active'" : ""}
     ORDER BY created_at DESC, code ASC`,
  );
  return result.rows;
}

export async function upsertDowntimeReasonMaster(
  input: DowntimeReasonMasterInput,
  userId: string,
  id?: string,
): Promise<DowntimeReasonMaster> {
  if (id) {
    const result = await pool.query<DowntimeReasonMaster>(
      `UPDATE downtime_reason_masters
       SET code = $2, name = $3, category = $4, description = $5, status = $6, updated_by = $7
       WHERE id = $1
       RETURNING id, code, name, category, description, status`,
      [id, input.code, input.name, input.category, input.description, input.status, userId],
    );
    const updated = result.rows[0];
    if (!updated) throw new NotFoundError("Downtime Reason Master not found.");
    return updated;
  }

  const result = await pool.query<DowntimeReasonMaster>(
    `INSERT INTO downtime_reason_masters (code, name, category, description, status, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $6)
     RETURNING id, code, name, category, description, status`,
    [input.code, input.name, input.category, input.description, input.status, userId],
  );
  return result.rows[0]!;
}

export async function updateMasterStatus(
  masterType: MasterTypeKey,
  id: string,
  status: MasterStatus,
  userId: string,
): Promise<{ id: string; status: MasterStatus }> {
  const tableName = MASTER_TABLE_MAP[masterType];
  const result = await pool.query<{ id: string; status: MasterStatus }>(
    `UPDATE ${tableName}
     SET status = $2, updated_by = $3
     WHERE id = $1
     RETURNING id, status`,
    [id, status, userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new NotFoundError("Master record not found.");
  }
  return row;
}
