import type { PoolClient } from "pg";

export type SequenceType =
  | "ORDER"
  | "SCM_REQUEST"
  | "INSPECTION"
  | "ISSUE"
  | "HANDOVER";

const SEQUENCE_CONFIG: Record<
  SequenceType,
  { seqName: string; prefix: string; pad: number; includeYear: boolean }
> = {
  ORDER: {
    seqName: "seq_production_order_num",
    prefix: "PO",
    pad: 4,
    includeYear: true,
  },
  SCM_REQUEST: {
    seqName: "seq_scm_material_req_num",
    prefix: "SCM-REQ",
    pad: 3,
    includeYear: false,
  },
  INSPECTION: {
    seqName: "seq_quality_inspection_num",
    prefix: "QC",
    pad: 4,
    includeYear: true,
  },
  ISSUE: {
    seqName: "seq_production_issue_num",
    prefix: "ISS",
    pad: 4,
    includeYear: true,
  },
  HANDOVER: {
    seqName: "seq_finished_goods_handover_num",
    prefix: "FGH",
    pad: 4,
    includeYear: true,
  },
};

export function formatDocumentCode(type: SequenceType, numericValue: number, year = new Date().getUTCFullYear()): string {
  const cfg = SEQUENCE_CONFIG[type];
  const padded = String(numericValue).padStart(cfg.pad, "0");
  return cfg.includeYear ? `${cfg.prefix}-${year}-${padded}` : `${cfg.prefix}-${padded}`;
}

export async function nextDocumentCode(
  client: PoolClient,
  type: SequenceType,
): Promise<string> {
  const cfg = SEQUENCE_CONFIG[type];
  const result = await client.query<{ val: string }>(`SELECT nextval('${cfg.seqName}')::text AS val`);
  const val = Number(result.rows[0]?.val ?? 1);
  return formatDocumentCode(type, val);
}
