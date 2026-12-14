# REST API v1 Reference

- **Base URL**: `http://localhost:4000/api/v1`
- **Interactive HTML Docs**: `GET /api/v1/docs`
- **OpenAPI 3.1 JSON**: `GET /api/v1/openapi.json`
- **Authentication**: `HttpOnly` cookie `sid` (sent via `withCredentials: true`) or `Authorization: Bearer <token>`.

---

## Response & Error Envelopes

### Success Envelope
```json
{
  "data": { ... },
  "meta": { "page": 1, "pageSize": 20, "totalItems": 42, "totalPages": 3 }
}
```

### Error Envelope
Every error includes a correlation `requestId` (also returned in the `X-Request-Id` header):

```json
{
  "error": {
    "code": "BUSINESS_RULE_VIOLATION",
    "message": "Handover quantity (100) cannot exceed available accepted quantity (80).",
    "requestId": "9f6e2f0a-...",
    "details": [{ "path": "handoverQty", "message": "..." }]
  }
}
```

| HTTP Status | Error Codes | Cause |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_INPUT_SYNTAX` | Zod schema or JSON syntax failure |
| `401` | `UNAUTHENTICATED`, `INVALID_CREDENTIALS` | Missing/expired session or wrong credentials |
| `403` | `PERMISSION_DENIED`, `ORIGIN_NOT_ALLOWED`, `ACCOUNT_DISABLED` | Role lacks required permission or disallowed `Origin` |
| `404` | `NOT_FOUND` | Unknown route or missing entity UUID |
| `409` | `UNIQUE_VIOLATION`, `FOREIGN_KEY_VIOLATION`, `CONCURRENT_MODIFICATION` | Duplicate master code/email or DB relation conflict |
| `422` | `BUSINESS_RULE_VIOLATION`, `CHECK_CONSTRAINT_VIOLATION`, domain codes | State machine or quantity invariant violation |
| `429` | `RATE_LIMITED` | Exceeded request/auth rate limit |

---

## Endpoints by Module

### Health & Docs
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Process liveness check |
| `GET` | `/health/ready` | Public | Live Neon Postgres ping & branch status |
| `GET` | `/api/v1/docs` | Public | HTML API reference |
| `GET` | `/api/v1/openapi.json` | Public | OpenAPI 3.1 JSON specification |

### Auth & RBAC (`/api/v1/auth`)
| Method | Path | Permission / Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | Public (rate-limited) | Authenticates user, sets `sid` cookie (or returns `accessToken` when `X-Auth-Mode: bearer`) |
| `POST` | `/auth/register` | Public (rate-limited) | Registers new `OPERATOR` account and starts session |
| `POST` | `/auth/logout` | Authenticated | Revokes current session in DB and clears cookie |
| `GET` | `/auth/me` | Authenticated | Returns current user profile, role, and permission list |
| `GET` | `/auth/roles` | Authenticated | Returns RBAC role definitions and permissions |

### Dashboard & Shared References
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/dashboard/snapshot` | `dashboard:view` | 7 KPIs, status breakdown, `v_daily_output_trend`, active/attention/due orders, quality alerts, open issues, synthesized alerts |
| `GET` | `/references` | `orders:view` OR `masters:view` | Shared ERP Products, Approved BOMs, and Confirmed Sales Orders |
| `GET` | `/references/products` | `orders:view` OR `masters:view` | Active Shared ERP Products |
| `GET` | `/references/sales-orders` | `orders:view` OR `masters:view` | Non-cancelled Shared Sales Orders |

### Sales Order Verification (`/api/v1/sales-orders`)
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/sales-orders` | `orders:view` | List incoming Confirmed Sales Orders with BOM, routing, SCM feasibility, and verification state (`?search=&verificationStatus=`) |
| `GET` | `/sales-orders/:salesOrderRef` | `orders:view` | Full Sales Order verification view: metadata, BOM feasibility lines vs SCM stock, linked `production_orders`, and immutable verification audit logs |
| `POST` | `/sales-orders/inbound` | `orders:verify_sales` | Receive or re-submit a Confirmed Sales Order from Sales & CRM into `Pending Verification` |
| `POST` | `/sales-orders/:salesOrderRef/verify` | `orders:verify_sales` | Record Production verification decision (`Verified`, `Clarification Requested`, or `Rejected` with remarks) and append audit log |

### Production Orders (`/api/v1/orders`)
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/orders` | `orders:view` | List orders with `search`, `status`, `priority`, `origin`, `sortBy`, `sortDir`, `page`, `pageSize` |
| `POST` | `/orders/manual` | `orders:create_manual` | Releases controlled Manual Production Order (enforces `verification_status = 'Verified'`) with routing ops, BOM materials & audit event; transitions `Confirmed` SO to `In Production` |
| `GET` | `/orders/:orderId` | `orders:view` | Full order view: order, materials, operations, inspections, issues, handovers, history |
| `POST` | `/orders/:orderId/materials/:materialId/requests` | `orders:create_manual` OR `execution:start_pause_resume` | Submits replenishment request to SCM (`SCM-REQ-NNN`) |

### Production Execution (`/api/v1/execution`)
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/execution/workspace` | `execution:view` | Orders, operations, recent history, and active downtime reasons |
| `POST` | `/execution/operations/:operationId/transition` | `execution:start_pause_resume` (`START`/`PAUSE`/`RESUME`) or `execution:complete_operation` (`COMPLETE`) | Transitions operation state and recalculates parent order state |
| `POST` | `/execution/operations/:operationId/output` | `execution:record_output` | Logs output (`outputQty <= target - produced`), updates operation/order totals, writes immutable output & history logs |

### Quality & Rework (`/api/v1/quality`)
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/quality/workspace` | `quality:view` | Inspections, orders, operations, active quality parameters & defect reasons |
| `POST` | `/quality/inspections` | `quality:inspect` | Records inspection (`accepted + rejected <= inspected`, `rework <= rejected`, bounded by uninspected produced units) |
| `PATCH` | `/quality/inspections/:inspectionId/rework` | `quality:rework` | Moves rework (`In Rework`, `Reinspected - Accepted`, `Reinspected - Scrapped`) and adjusts order counts |

### Production Issues (`/api/v1/issues`)
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/issues/workspace` | `issues:view` | Issues, orders, operations, and active downtime reasons |
| `POST` | `/issues` | `issues:report` | Reports new shop floor issue (`ISS-YYYY-NNNN`) |
| `PATCH` | `/issues/:issueId/status` | `issues:resolve` | Transitions issue to `In Progress` or `Resolved` (requires `resolutionRemarks`) |

### Finished Goods Handover (`/api/v1/handover`)
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/handover/workspace` | `handover:view` | Handover history & production orders |
| `POST` | `/handover` | `handover:submit` | Submits handover (`qty <= accepted - handedOver`) in `Pending SCM Receipt` state |
| `PATCH` | `/handover/:handoverId/scm-receipt` | `handover:submit` | Updates SCM receipt status (`Partially Received` / `Received by SCM`) & GRN ref |

### Production Masters (`/api/v1/masters`)
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/masters` | `masters:view` | All 6 Production masters + shared ERP products |
| `POST` / `PUT` | `/masters/operations` (`/:id`) | `masters:manage` | Create / update Operation Master |
| `POST` / `PUT` | `/masters/work-centres` (`/:id`) | `masters:manage` | Create / update Work Centre Master |
| `POST` / `PUT` | `/masters/routings` (`/:id`) | `masters:manage` | Create / update Routing Master & normalized `routing_steps` |
| `POST` / `PUT` | `/masters/quality-parameters` (`/:id`) | `masters:manage` | Create / update Quality Parameter Master |
| `POST` / `PUT` | `/masters/defect-reasons` (`/:id`) | `masters:manage` | Create / update Defect Reason Master |
| `POST` / `PUT` | `/masters/downtime-reasons` (`/:id`) | `masters:manage` | Create / update Downtime Reason Master |
| `PATCH` | `/masters/:masterType/:id/status` | `masters:manage` | Activate or deactivate a master record |

### Operational Reports (`/api/v1/reports`)
| Method | Path | Required Permission | Description |
| --- | --- | --- | --- |
| `GET` | `/reports/dataset` | `reports:view` | Filtered orders, daily trends, inspections, issues, handovers |
| `GET` | `/reports/:reportType` | `reports:view` | Specific report (`order-wise`, `daily-output`, `accepted-rejected`, `completion`, `pending-orders`, `issues-downtime`, `quality-inspection`, `rework-summary`) in JSON or RFC-4180 CSV (`?format=csv`) |
