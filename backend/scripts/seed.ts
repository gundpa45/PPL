import bcrypt from "bcryptjs";
import { createDirectPool } from "../src/db/pool.js";

const SEED_PASSWORD = process.env.SEED_USER_PASSWORD || "TalentEdge@2026!";

const IDS = {
  users: {
    pm: "11111111-1111-4111-8111-111111111101",
    ps: "11111111-1111-4111-8111-111111111102",
    op: "11111111-1111-4111-8111-111111111103",
    qi: "11111111-1111-4111-8111-111111111104",
  },
  ops: {
    cut: "22222222-2222-4222-8222-222222222201",
    mch: "22222222-2222-4222-8222-222222222202",
    asm: "22222222-2222-4222-8222-222222222203",
    fin: "22222222-2222-4222-8222-222222222204",
    pck: "22222222-2222-4222-8222-222222222205",
  },
  wcs: {
    cut: "33333333-3333-4333-8333-333333333301",
    cnc: "33333333-3333-4333-8333-333333333302",
    asm: "33333333-3333-4333-8333-333333333303",
    fin: "33333333-3333-4333-8333-333333333304",
    pck: "33333333-3333-4333-8333-333333333305",
  },
  routings: {
    rt1: "44444444-4444-4444-8444-444444444401",
    rt2: "44444444-4444-4444-8444-444444444402",
  },
  orders: {
    ord1: "55555555-5555-4555-8555-555555555501",
    ord2: "55555555-5555-4555-8555-555555555502",
    ord3: "55555555-5555-4555-8555-555555555503",
    ord4: "55555555-5555-4555-8555-555555555504",
    ord5: "55555555-5555-4555-8555-555555555505",
    ord6: "55555555-5555-4555-8555-555555555506",
  },
  orderOps: {
    op101: "66666666-6666-4666-8666-666666666101",
    op102: "66666666-6666-4666-8666-666666666102",
    op103: "66666666-6666-4666-8666-666666666103",
    op201: "66666666-6666-4666-8666-666666666201",
    op202: "66666666-6666-4666-8666-666666666202",
    op301: "66666666-6666-4666-8666-666666666301",
    op401: "66666666-6666-4666-8666-666666666401",
    op501: "66666666-6666-4666-8666-666666666501",
    op601: "66666666-6666-4666-8666-666666666601",
  },
};

function offsetDate(daysFromToday: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + daysFromToday);
  return dt.toISOString().slice(0, 10);
}

function offsetIso(daysFromToday: number, hourUtc: number, minuteUtc = 0): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + daysFromToday);
  dt.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return dt.toISOString();
}

async function seed(): Promise<void> {
  const directPool = createDirectPool();
  const client = await directPool.connect();
  try {
    await client.query("BEGIN");

    const passwordHash = await bcrypt.hash(SEED_PASSWORD, 12);

    // 1. Users across all 4 ERP roles
    const users = [
      {
        id: IDS.users.pm,
        employeeCode: "EMP-PM-001",
        email: "r.deshmukh@talentedge-erp.local",
        fullName: "Rohan Deshmukh",
        initials: "RD",
        roleCode: "PRODUCTION_MANAGER",
        department: "Production Management",
      },
      {
        id: IDS.users.ps,
        employeeCode: "EMP-PS-002",
        email: "m.kulkarni@talentedge-erp.local",
        fullName: "Meera Kulkarni",
        initials: "MK",
        roleCode: "PRODUCTION_SUPERVISOR",
        department: "Shop Floor Supervision",
      },
      {
        id: IDS.users.op,
        employeeCode: "EMP-OP-003",
        email: "v.pawar@talentedge-erp.local",
        fullName: "Vikram Pawar",
        initials: "VP",
        roleCode: "OPERATOR",
        department: "Manufacturing Floor",
      },
      {
        id: IDS.users.qi,
        employeeCode: "EMP-QI-004",
        email: "a.joshi@talentedge-erp.local",
        fullName: "Ananya Joshi",
        initials: "AJ",
        roleCode: "QUALITY_INSPECTOR",
        department: "Quality Assurance",
      },
    ];

    for (const u of users) {
      await client.query(
        `INSERT INTO users (id, employee_code, email, password_hash, full_name, initials, role_code, department)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (email) DO NOTHING`,
        [u.id, u.employeeCode, u.email, passwordHash, u.fullName, u.initials, u.roleCode, u.department],
      );
    }

    // 2. Shared ERP Products & BOM References (Read-Only in Production)
    const products = [
      ["PRD-VH-A2", "Industrial Valve Housing A2", "Units", "BOM-104", "Rev B", "Cast ductile iron body, CNC bore tolerance ±0.02mm, hydrostatic test 16 bar."],
      ["PRD-SB-M6", "Precision Steel Bracket M6", "Units", "BOM-219", "Rev A", "SS 304 4mm laser-cut & bent bracket, burr-free edges, passivation finish."],
      ["PRD-HM-H4", "Hydraulic Manifold Block H4", "Units", "BOM-308", "Rev C", "6061-T6 aluminum block, 4-port cross-drilled, anodized clear coat."],
      ["PRD-CP-C1", "Control Panel Enclosure C1", "Units", "BOM-112", "Rev A", "CRCA 1.6mm sheet enclosure, IP54 gasketed door, powder coat RAL 7035."],
      ["PRD-GS-D8", "Drive Shaft Coupling D8", "Units", "BOM-402", "Rev D", "EN24 alloy steel machined coupling, induction hardened keyway."],
    ];

    for (const p of products) {
      await client.query(
        `INSERT INTO shared_products (product_code, product_name, uom, approved_bom_ref, bom_revision, specifications)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (product_code) DO NOTHING`,
        p,
      );
    }

    const bomMaterials = [
      ["PRD-VH-A2", "RM-DI-400", "Ductile Iron Valve Casting Blank", "Pcs", 1, 440],
      ["PRD-VH-A2", "RM-GSK-18", "EPDM Flange Seal Kit 18mm", "Sets", 1, 500],
      ["PRD-SB-M6", "RM-SS304-4", "SS 304 Cold Rolled Sheet 4mm", "Kg", 1.5, 780],
      ["PRD-HM-H4", "RM-AL6061-B", "6061-T6 Aluminum Billet 120x120", "Pcs", 1, 290],
      ["PRD-CP-C1", "RM-CRCA-16", "CRCA Steel Sheet 1.6mm", "Sheets", 1, 140],
      ["PRD-GS-D8", "RM-EN24-R", "EN24 Alloy Steel Round Bar 85mm", "Pcs", 1, 340],
    ];

    for (const m of bomMaterials) {
      await client.query(
        `INSERT INTO shared_bom_materials (product_code, material_code, material_name, uom, qty_per_unit, available_in_scm)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (product_code, material_code) DO NOTHING`,
        m,
      );
    }

    // 3. Shared Sales Orders (with Production verification workflow state)
    const salesOrders: Array<unknown[]> = [
      [
        "SO-2026-8820",
        "Apex Fluid Systems Pvt. Ltd.",
        "PRD-VH-A2",
        300,
        offsetDate(-4),
        "Fulfilled",
        offsetIso(-10, 9, 0),
        "Verified",
        IDS.users.pm,
        "Rohan Deshmukh",
        offsetIso(-9, 10, 30),
        "BOM-104 Rev B, routing RT-VH-A2, and SCM ductile casting stock verified.",
      ],
      [
        "SO-2026-8841",
        "Apex Fluid Systems Pvt. Ltd.",
        "PRD-VH-A2",
        400,
        offsetDate(2),
        "In Production",
        offsetIso(-3, 11, 15),
        "Verified",
        IDS.users.pm,
        "Rohan Deshmukh",
        offsetIso(-2, 9, 45),
        "Verified BOM, active routing, and priority machining slot.",
      ],
      [
        "SO-2026-8849",
        "Meridian Heavy Engineering",
        "PRD-SB-M6",
        600,
        offsetDate(-1),
        "In Production",
        offsetIso(-4, 14, 0),
        "Verified",
        IDS.users.pm,
        "Rohan Deshmukh",
        offsetIso(-3, 15, 20),
        "Verified SS 304 sheet allocation with partial SCM replenishment approved.",
      ],
      [
        "SO-2026-8853",
        "Kaveri Hydraulics Corp.",
        "PRD-HM-H4",
        250,
        offsetDate(0),
        "In Production",
        offsetIso(-4, 10, 0),
        "Verified",
        IDS.users.pm,
        "Rohan Deshmukh",
        offsetIso(-3, 12, 10),
        "Verified aluminum billet availability and CNC capacity.",
      ],
      [
        "SO-2026-8860",
        "Voltaic Automation Solutions",
        "PRD-CP-C1",
        180,
        offsetDate(6),
        "In Production",
        offsetIso(-2, 16, 0),
        "Verified",
        IDS.users.pm,
        "Rohan Deshmukh",
        offsetIso(-1, 11, 0),
        "Verified with CRCA sheet replenishment request noted for SCM.",
      ],
      [
        "SO-2026-8867",
        "Bharat Power Transmission",
        "PRD-GS-D8",
        300,
        offsetDate(5),
        "Confirmed",
        offsetIso(-1, 13, 30),
        "Verified",
        IDS.users.pm,
        "Rohan Deshmukh",
        offsetIso(-1, 15, 0),
        "Engineering BOM-402 Rev D and EN24 alloy bar stock verified; ready for Production Order release.",
      ],
      [
        "SO-2026-8874",
        "Titan Flow Controls Ltd.",
        "PRD-VH-A2",
        150,
        offsetDate(8),
        "Confirmed",
        offsetIso(0, 8, 30),
        "Pending Verification",
        null,
        null,
        null,
        null,
      ],
      [
        "SO-2026-8879",
        "Shakti Industrial Drives",
        "PRD-GS-D8",
        120,
        offsetDate(10),
        "Confirmed",
        offsetIso(0, 9, 45),
        "Pending Verification",
        null,
        null,
        null,
        null,
      ],
      [
        "SO-2026-8882",
        "Helios Switchgear Systems",
        "PRD-CP-C1",
        220,
        offsetDate(7),
        "Confirmed",
        offsetIso(-1, 16, 15),
        "Clarification Requested",
        IDS.users.ps,
        "Meera Kulkarni",
        offsetIso(0, 7, 50),
        "SCM holds 140 CRCA sheets vs 220 required; confirm split delivery or lead-time extension with customer.",
      ],
    ];

    for (const so of salesOrders) {
      await client.query(
        `INSERT INTO shared_sales_orders (
          sales_order_ref, customer_name, product_code, ordered_qty, promised_date, status,
          sent_to_production_at, verification_status, verified_by_id, verified_by, verified_at, verification_remarks
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (sales_order_ref) DO NOTHING`,
        so,
      );
    }

    // Backfill seeded Confirmed SO-2026-8867 if it existed from prior seed without verification metadata
    await client.query(
      `UPDATE shared_sales_orders
       SET
         verification_status = 'Verified',
         verified_by_id = $1,
         verified_by = 'Rohan Deshmukh',
         verified_at = COALESCE(verified_at, NOW()),
         verification_remarks = COALESCE(
           verification_remarks,
           'Engineering BOM-402 Rev D and EN24 alloy bar stock verified; ready for Production Order release.'
         )
       WHERE sales_order_ref = 'SO-2026-8867'
         AND verified_by IS NULL`,
      [IDS.users.pm],
    );

    const salesOrderLogs: Array<unknown[]> = [
      [
        "SO-2026-8867",
        "Received from Sales & CRM",
        null,
        "Pending Verification",
        null,
        "Sales & CRM Sync",
        "Confirmed Sales Order pushed to Production feasibility queue.",
        offsetIso(-1, 13, 30),
      ],
      [
        "SO-2026-8867",
        "Verified",
        "Pending Verification",
        "Verified",
        IDS.users.pm,
        "Rohan Deshmukh",
        "Engineering BOM-402 Rev D and EN24 alloy bar stock verified; ready for Production Order release.",
        offsetIso(-1, 15, 0),
      ],
      [
        "SO-2026-8874",
        "Received from Sales & CRM",
        null,
        "Pending Verification",
        null,
        "Sales & CRM Sync",
        "Confirmed Sales Order received from Sales & CRM for Production verification.",
        offsetIso(0, 8, 30),
      ],
      [
        "SO-2026-8879",
        "Received from Sales & CRM",
        null,
        "Pending Verification",
        null,
        "Sales & CRM Sync",
        "Confirmed Sales Order received from Sales & CRM for Production verification.",
        offsetIso(0, 9, 45),
      ],
      [
        "SO-2026-8882",
        "Received from Sales & CRM",
        null,
        "Pending Verification",
        null,
        "Sales & CRM Sync",
        "Confirmed Sales Order received from Sales & CRM for Production verification.",
        offsetIso(-1, 16, 15),
      ],
      [
        "SO-2026-8882",
        "Clarification Requested",
        "Pending Verification",
        "Clarification Requested",
        IDS.users.ps,
        "Meera Kulkarni",
        "SCM holds 140 CRCA sheets vs 220 required; confirm split delivery or lead-time extension with customer.",
        offsetIso(0, 7, 50),
      ],
    ];

    for (const log of salesOrderLogs) {
      await client.query(
        `INSERT INTO sales_order_verification_logs (
          sales_order_ref, action, previous_status, new_status, actor_id, actor_name, remarks, created_at
        )
        SELECT $1, $2, $3, $4, $5, $6, $7, $8
        WHERE NOT EXISTS (
          SELECT 1 FROM sales_order_verification_logs existing
          WHERE existing.sales_order_ref = $1 AND existing.action = $2
        )`,
        log,
      );
    }

    // 4. Production Masters
    const opMasters = [
      [IDS.ops.cut, "OP-CUT", "Cutting & Blanking", "Primary raw material cutting, shearing, or band-saw blanking to size."],
      [IDS.ops.mch, "OP-MCH", "CNC Machining", "Precision turning, milling, boring, and drilling on CNC work centres."],
      [IDS.ops.asm, "OP-ASM", "Sub-Assembly", "Mechanical fitting, fastening, and seal/gasket installation."],
      [IDS.ops.fin, "OP-FIN", "Surface Finishing", "Deburring, polishing, coating, or anodizing preparation."],
      [IDS.ops.pck, "OP-PCK", "Final Packing", "Protective wrapping, labeling, and palletization for SCM handover."],
    ];
    for (const op of opMasters) {
      await client.query(
        `INSERT INTO operation_masters (id, code, name, description, status, created_by)
         VALUES ($1, $2, $3, $4, 'Active', $5)
         ON CONFLICT (code) DO NOTHING`,
        [...op, IDS.users.pm],
      );
    }

    const wcMasters = [
      [IDS.wcs.cut, "WC-CUT-01", "Cutting & Laser Bay", "Shop Floor · Bay A", "Band saws, hydraulic shears, and fiber laser cutting station."],
      [IDS.wcs.cnc, "WC-CNC-02", "CNC Machining Cell 2", "Shop Floor · Bay B", "3-axis VMC and CNC turning centres for precision housings."],
      [IDS.wcs.asm, "WC-ASM-01", "Mechanical Assembly Line 1", "Shop Floor · Bay C", "Torque-controlled assembly benches and pressure test rig."],
      [IDS.wcs.fin, "WC-FIN-01", "Finishing & Coating Line", "Shop Floor · Bay D", "Deburring, surface treatment, and powder coating booth."],
      [IDS.wcs.pck, "WC-PCK-01", "Packing & Dispatch Staging", "Shop Floor · Bay E", "Final packaging and SCM handover staging area."],
    ];
    for (const wc of wcMasters) {
      await client.query(
        `INSERT INTO work_centre_masters (id, code, name, location, description, status, created_by)
         VALUES ($1, $2, $3, $4, $5, 'Active', $6)
         ON CONFLICT (code) DO NOTHING`,
        [...wc, IDS.users.pm],
      );
    }

    await client.query(
      `INSERT INTO routing_masters (id, code, product_code, name, status, created_by)
       VALUES
         ($1, 'RT-VH-A2', 'PRD-VH-A2', 'Valve Housing Standard Routing', 'Active', $3),
         ($2, 'RT-SB-M6', 'PRD-SB-M6', 'Steel Bracket Fabrication Routing', 'Active', $3)
       ON CONFLICT (code) DO NOTHING`,
      [IDS.routings.rt1, IDS.routings.rt2, IDS.users.pm],
    );

    const routingSteps = [
      [IDS.routings.rt1, 10, IDS.ops.mch, IDS.wcs.cnc],
      [IDS.routings.rt1, 20, IDS.ops.asm, IDS.wcs.asm],
      [IDS.routings.rt1, 30, IDS.ops.pck, IDS.wcs.pck],
      [IDS.routings.rt2, 10, IDS.ops.cut, IDS.wcs.cut],
      [IDS.routings.rt2, 20, IDS.ops.fin, IDS.wcs.fin],
    ];
    for (const st of routingSteps) {
      await client.query(
        `INSERT INTO routing_steps (routing_id, sequence, operation_id, work_centre_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (routing_id, sequence) DO NOTHING`,
        st,
      );
    }

    const qualityParams = [
      ["QP-DIM-01", "Bore & Thread Dimensional Check", "CNC Machining / Valve Housing", "Coordinate / air-gauge check on primary bore and flange holes.", "Within ±0.02 mm of drawing specification."],
      ["QP-HYD-02", "Hydrostatic Pressure Leak Test", "Sub-Assembly / Valve & Manifold", "Pressurize assembly with test fluid for 5 minutes.", "Zero pressure drop or weeping at 16 bar."],
      ["QP-SUR-03", "Surface Finish & Coating Adhesion", "Surface Finishing", "Visual inspection under 1000 lux light and cross-hatch check.", "No pinholes, runs, or edge burrs."],
    ];
    for (const qp of qualityParams) {
      await client.query(
        `INSERT INTO quality_parameter_masters (code, name, applicable_to, inspection_criteria, acceptance_criteria, status, created_by)
         VALUES ($1, $2, $3, $4, $5, 'Active', $6)
         ON CONFLICT (code) DO NOTHING`,
        [...qp, IDS.users.pm],
      );
    }

    const defectReasons = [
      ["DEF-DIM", "Dimensional Out-of-Tolerance", "Bore, length, or hole pitch exceeds approved drawing tolerance."],
      ["DEF-SUR", "Surface Scratch / Burr", "Visible surface scoring, sharp edge burr, or coating blemish."],
      ["DEF-LEK", "Pressure Test Leakage", "Failed hydrostatic or pneumatic seal integrity check."],
      ["DEF-MAT", "Raw Material Casting Porosity", "Internal void or inclusion exposed during machining."],
    ];
    for (const dr of defectReasons) {
      await client.query(
        `INSERT INTO defect_reason_masters (code, name, description, status, created_by)
         VALUES ($1, $2, $3, 'Active', $4)
         ON CONFLICT (code) DO NOTHING`,
        [...dr, IDS.users.pm],
      );
    }

    const downtimeReasons = [
      ["DT-MAT", "Material Shortage / Awaiting SCM Issue", "Downtime", "Production paused waiting for raw material replenishment from SCM."],
      ["DT-TOOL", "Tool Wear / Setup Adjustment", "Downtime", "Planned or unplanned tool insert change and zeroing."],
      ["DT-MAINT", "Equipment Maintenance Hold", "Hold", "Machine temporarily paused for mechanical or electrical check."],
      ["DT-QA", "In-Process Quality Hold", "Hold", "Batch paused pending Quality Inspector first-article verification."],
      ["DT-SHIFT", "End of Shift Handover Pause", "Production Status", "Controlled pause between manufacturing shifts."],
    ];
    for (const dt of downtimeReasons) {
      await client.query(
        `INSERT INTO downtime_reason_masters (code, name, category, description, status, created_by)
         VALUES ($1, $2, $3, $4, 'Active', $5)
         ON CONFLICT (code) DO NOTHING`,
        [...dt, IDS.users.pm],
      );
    }

    // 5. Production Orders (skip transactional seed if orders already exist)
    const { rowCount: existingOrderCount } = await client.query(
      "SELECT 1 FROM production_orders LIMIT 1",
    );

    if (!existingOrderCount) {
      const orders = [
        [
          IDS.orders.ord1, "PO-2026-0104", "SO-2026-8841", "Apex Fluid Systems Pvt. Ltd.",
          "PRD-VH-A2", "Industrial Valve Housing A2", "Units", "BOM-104", "Rev B",
          "Cast ductile iron body, CNC bore tolerance ±0.02mm, hydrostatic test 16 bar.",
          "Planning", 400, 310, 260, 10, 6, 180, offsetDate(-6), offsetDate(2),
          "High", "Active", "Ready", IDS.users.ps, "Meera Kulkarni", null, IDS.users.pm,
        ],
        [
          IDS.orders.ord2, "PO-2026-0107", "SO-2026-8849", "Meridian Heavy Engineering",
          "PRD-SB-M6", "Precision Steel Bracket M6", "Units", "BOM-219", "Rev A",
          "SS 304 4mm laser-cut & bent bracket, burr-free edges, passivation finish.",
          "Planning", 600, 420, 405, 15, 8, 300, offsetDate(-8), offsetDate(-1),
          "High", "Delayed", "Shortage", IDS.users.ps, "Meera Kulkarni", null, IDS.users.pm,
        ],
        [
          IDS.orders.ord3, "PO-2026-0112", "SO-2026-8853", "Kaveri Hydraulics Corp.",
          "PRD-HM-H4", "Hydraulic Manifold Block H4", "Units", "BOM-308", "Rev C",
          "6061-T6 aluminum block, 4-port cross-drilled, anodized clear coat.",
          "Planning", 250, 215, 190, 5, 0, 120, offsetDate(-5), offsetDate(0),
          "High", "Active", "Ready", IDS.users.ps, "Meera Kulkarni", null, IDS.users.pm,
        ],
        [
          IDS.orders.ord4, "PO-2026-0115", "SO-2026-8860", "Voltaic Automation Solutions",
          "PRD-CP-C1", "Control Panel Enclosure C1", "Units", "BOM-112", "Rev A",
          "CRCA 1.6mm sheet enclosure, IP54 gasketed door, powder coat RAL 7035.",
          "Manual", 180, 60, 55, 0, 0, 0, offsetDate(-2), offsetDate(6),
          "Normal", "Paused", "Partial", IDS.users.ps, "Meera Kulkarni",
          "Manual order released prior to Planning module cutover for urgent customer trial.", IDS.users.pm,
        ],
        [
          IDS.orders.ord5, "PO-2026-0118", "SO-2026-8867", "Bharat Power Transmission",
          "PRD-GS-D8", "Drive Shaft Coupling D8", "Units", "BOM-402", "Rev D",
          "EN24 alloy steel machined coupling, induction hardened keyway.",
          "Planning", 300, 0, 0, 0, 0, 0, offsetDate(1), offsetDate(5),
          "Normal", "Pending", "Ready", IDS.users.ps, "Meera Kulkarni", null, IDS.users.pm,
        ],
        [
          IDS.orders.ord6, "PO-2026-0098", "SO-2026-8820", "Apex Fluid Systems Pvt. Ltd.",
          "PRD-VH-A2", "Industrial Valve Housing A2", "Units", "BOM-104", "Rev B",
          "Cast ductile iron body, CNC bore tolerance ±0.02mm, hydrostatic test 16 bar.",
          "Planning", 300, 300, 294, 6, 0, 294, offsetDate(-14), offsetDate(-4),
          "Normal", "Completed", "Ready", IDS.users.ps, "Meera Kulkarni", null, IDS.users.pm,
        ],
      ];

      for (const o of orders) {
        await client.query(
          `INSERT INTO production_orders (
            id, order_number, sales_order_ref, customer_name, product_code, product_name,
            uom, approved_bom_ref, bom_revision, specifications, origin, target_qty,
            produced_qty, accepted_qty, rejected_qty, rework_qty, handed_over_qty,
            start_date, due_date, priority, status, material_readiness,
            assigned_supervisor_id, assigned_supervisor, notes, created_by
          ) VALUES (
            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26
          )`,
          o,
        );
      }

      // 6. Order Materials
      const orderMaterials = [
        [IDS.orders.ord1, "RM-DI-400", "Ductile Iron Valve Casting Blank", "Pcs", 400, 440, 400, 360, 0, null, "SCM-ISS-4120"],
        [IDS.orders.ord1, "RM-GSK-18", "EPDM Flange Seal Kit 18mm", "Sets", 400, 500, 400, 400, 0, null, "SCM-ISS-4121"],
        [IDS.orders.ord2, "RM-SS304-4", "SS 304 Cold Rolled Sheet 4mm", "Kg", 900, 780, 780, 780, 120, "SCM-REQ-904", "SCM-ISS-4098"],
        [IDS.orders.ord3, "RM-AL6061-B", "6061-T6 Aluminum Billet 120x120", "Pcs", 250, 290, 250, 250, 0, null, "SCM-ISS-4134"],
        [IDS.orders.ord4, "RM-CRCA-16", "CRCA Steel Sheet 1.6mm", "Sheets", 180, 140, 140, 90, 40, "SCM-REQ-911", "SCM-ISS-4142"],
        [IDS.orders.ord5, "RM-EN24-R", "EN24 Alloy Steel Round Bar 85mm", "Pcs", 300, 340, 300, 0, 0, "SCM-REQ-918", null],
        [IDS.orders.ord6, "RM-DI-400", "Ductile Iron Valve Casting Blank", "Pcs", 300, 440, 300, 300, 0, null, "SCM-ISS-4040"],
      ];

      for (const om of orderMaterials) {
        const res = await client.query<{ id: string }>(
          `INSERT INTO order_materials (
            order_id, material_code, material_name, uom, required_qty,
            available_in_scm, reserved_qty, issued_qty, shortage_qty, pending_request_ref, issue_reference
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
          RETURNING id`,
          om,
        );
        const orderId = om[0] as string;
        const reqQty = om[4] as number;
        const availQty = om[5] as number;
        const shortage = om[8] as number;
        const reqRef = om[9] as string | null;
        const matId = res.rows[0]?.id;
        if (reqRef && matId) {
          await client.query(
            `INSERT INTO scm_material_requests (
              request_number, order_id, order_material_id, requested_qty, status,
              requested_by_id, requested_by_name, remarks
            ) VALUES ($1,$2,$3,$4,'Submitted',$5,'Meera Kulkarni',$6)
            ON CONFLICT (request_number) DO NOTHING`,
            [
              reqRef,
              orderId,
              matId,
              shortage > 0 ? shortage : Math.max(1, reqQty - (availQty > reqQty ? 0 : availQty)),
              IDS.users.ps,
              "Initial material replenishment request submitted to SCM.",
            ],
          );
        }
      }

      // 7. Order Operations
      const orderOps = [
        [IDS.orderOps.op101, IDS.orders.ord1, 10, "OP-MCH", "CNC Machining", "WC-CNC-02", "CNC Machining Cell 2", 400, 310, "In Progress", null, offsetIso(-5, 9), null, offsetIso(0, 14, 20), IDS.users.ps, "Meera Kulkarni"],
        [IDS.orderOps.op102, IDS.orders.ord1, 20, "OP-ASM", "Sub-Assembly", "WC-ASM-01", "Mechanical Assembly Line 1", 400, 260, "In Progress", null, offsetIso(-3, 10), null, offsetIso(0, 12, 15), IDS.users.op, "Vikram Pawar"],
        [IDS.orderOps.op103, IDS.orders.ord1, 30, "OP-PCK", "Final Packing", "WC-PCK-01", "Packing & Dispatch Staging", 400, 180, "Not Started", null, null, null, offsetIso(-1, 17, 0), IDS.users.pm, "Rohan Deshmukh"],
        [IDS.orderOps.op201, IDS.orders.ord2, 10, "OP-CUT", "Cutting & Blanking", "WC-CUT-01", "Cutting & Laser Bay", 600, 420, "Paused", "Material Shortage / Awaiting SCM Issue", offsetIso(-7, 8), null, offsetIso(0, 9, 40), IDS.users.ps, "Meera Kulkarni"],
        [IDS.orderOps.op202, IDS.orders.ord2, 20, "OP-FIN", "Surface Finishing", "WC-FIN-01", "Finishing & Coating Line", 600, 405, "Not Started", null, null, null, offsetIso(-1, 18, 10), IDS.users.ps, "Meera Kulkarni"],
        [IDS.orderOps.op301, IDS.orders.ord3, 10, "OP-MCH", "CNC Machining", "WC-CNC-02", "CNC Machining Cell 2", 250, 215, "In Progress", null, offsetIso(-4, 9), null, offsetIso(0, 15, 5), IDS.users.op, "Vikram Pawar"],
        [IDS.orderOps.op401, IDS.orders.ord4, 10, "OP-CUT", "Cutting & Blanking", "WC-CUT-01", "Cutting & Laser Bay", 180, 60, "Paused", "Tool Wear / Setup Adjustment", offsetIso(-2, 10), null, offsetIso(0, 11, 30), IDS.users.ps, "Meera Kulkarni"],
        [IDS.orderOps.op501, IDS.orders.ord5, 10, "OP-MCH", "CNC Machining", "WC-CNC-02", "CNC Machining Cell 2", 300, 0, "Not Started", null, null, null, offsetIso(0, 8, 0), IDS.users.pm, "Rohan Deshmukh"],
        [IDS.orderOps.op601, IDS.orders.ord6, 10, "OP-MCH", "CNC Machining", "WC-CNC-02", "CNC Machining Cell 2", 300, 300, "Completed", null, offsetIso(-13, 8), offsetIso(-4, 16, 40), offsetIso(-4, 16, 40), IDS.users.ps, "Meera Kulkarni"],
      ];

      for (const op of orderOps) {
        await client.query(
          `INSERT INTO order_operations (
            id, order_id, sequence, operation_code, operation_name, work_centre_code,
            work_centre_name, target_qty, produced_qty, status, pause_reason,
            started_at, completed_at, last_updated_at, last_updated_by_id, last_updated_by
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          op,
        );
      }

      // 8. Daily Production Targets & Output Logs (6-day live trend)
      const dailyTargets: Array<[number, number]> = [
        [-5, 280], [-4, 310], [-3, 260], [-2, 300], [-1, 340], [0, 350],
      ];
      for (const [offset, planned] of dailyTargets) {
        await client.query(
          `INSERT INTO daily_production_targets (target_date, planned_units)
           VALUES ($1, $2) ON CONFLICT (target_date) DO NOTHING`,
          [offsetDate(offset), planned],
        );
      }

      const outputLogs = [
        [IDS.orders.ord6, IDS.orderOps.op601, 265, -5, 15, IDS.users.ps, "Meera Kulkarni", "Completed valve housing roughing batch."],
        [IDS.orders.ord1, IDS.orderOps.op101, 145, -4, 11, IDS.users.ps, "Meera Kulkarni", "Morning CNC machining batch."],
        [IDS.orders.ord2, IDS.orderOps.op201, 153, -4, 16, IDS.users.op, "Vikram Pawar", "Bracket laser blanking shift 2."],
        [IDS.orders.ord2, IDS.orderOps.op201, 240, -3, 14, IDS.users.op, "Vikram Pawar", "Bracket blanking continued."],
        [IDS.orders.ord1, IDS.orderOps.op101, 100, -2, 13, IDS.users.ps, "Meera Kulkarni", "Cell 2 precision bore run."],
        [IDS.orders.ord3, IDS.orderOps.op301, 174, -2, 17, IDS.users.op, "Vikram Pawar", "Manifold cross-drilling batch 1-3."],
        [IDS.orders.ord4, IDS.orderOps.op401, 60, -1, 12, IDS.users.ps, "Meera Kulkarni", "Trial panel sheet blanking."],
        [IDS.orders.ord2, IDS.orderOps.op201, 27, -1, 15, IDS.users.op, "Vikram Pawar", "Additional bracket blanking before material hold."],
        [IDS.orders.ord2, IDS.orderOps.op202, 198, -1, 17, IDS.users.ps, "Meera Kulkarni", "Surface finishing batch completed for bracket sub-lot."],
        [IDS.orders.ord3, IDS.orderOps.op301, 41, 0, 10, IDS.users.op, "Vikram Pawar", "Completed batch #4 cross-drilling without tool chatter."],
        [IDS.orders.ord1, IDS.orderOps.op101, 65, 0, 14, IDS.users.ps, "Meera Kulkarni", "Morning shift CNC output verified on Cell 2."],
        [IDS.orders.ord1, IDS.orderOps.op102, 189, 0, 11, IDS.users.op, "Vikram Pawar", "Sub-assembly seal installation run."],
      ];

      for (const log of outputLogs) {
        const [orderId, opId, qty, dayOff, hour, uid, uName, remarks] = log as [
          string, string, number, number, number, string, string, string,
        ];
        await client.query(
          `INSERT INTO production_output_logs (
            order_id, operation_id, output_qty, recorded_at, recorded_date, recorded_by_id, recorded_by, remarks
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [orderId, opId, qty, offsetIso(dayOff, hour), offsetDate(dayOff), uid, uName, remarks],
        );
      }

      // 9. Quality Inspections
      const inspections = [
        [
          "QC-2026-0512", IDS.orders.ord1, "OP-MCH", "CNC Machining",
          "Bore & Thread Dimensional Check (±0.02mm)", 140, 130, 10, 6,
          "Dimensional Out-of-Tolerance",
          "6 housings flagged for light bore honing rework; 4 scrapped due to casting porosity.",
          IDS.users.qi, "Ananya Joshi", offsetDate(0), "Partial Hold", "Pending Rework",
          "Scheduled for CNC honing fixture pass on Cell 2.", null, null, null,
        ],
        [
          "QC-2026-0513", IDS.orders.ord2, "OP-CUT", "Cutting & Blanking",
          "Surface Finish & Coating Adhesion", 220, 205, 15, 8,
          "Surface Scratch / Burr",
          "8 brackets sent back for manual deburring; 7 edge-cracked during bend.",
          IDS.users.qi, "Ananya Joshi", offsetDate(-1), "Partial Hold", "In Rework",
          "Deburring in progress at Finishing Bay.", null, null, null,
        ],
        [
          "QC-2026-0514", IDS.orders.ord3, "OP-MCH", "CNC Machining",
          "Hydrostatic Pressure Leak Test (16 bar)", 195, 190, 5, 0,
          "Pressure Test Leakage",
          "5 blocks failed cross-port pressure hold; quarantined for scrap disposal.",
          IDS.users.qi, "Ananya Joshi", offsetDate(0), "Passed", "None",
          null, null, null, null,
        ],
        [
          "QC-2026-0508", IDS.orders.ord6, "OP-MCH", "CNC Machining",
          "Bore & Thread Dimensional Check", 300, 294, 6, 0,
          "Raw Material Casting Porosity",
          "Final batch verified and cleared for SCM finished goods handover.",
          IDS.users.qi, "Ananya Joshi", offsetDate(-4), "Passed", "None",
          null, null, null, null,
        ],
      ];

      for (const qi of inspections) {
        await client.query(
          `INSERT INTO quality_inspections (
            inspection_number, order_id, operation_code, operation_name, parameter_summary,
            inspected_qty, accepted_qty, rejected_qty, rework_qty, defect_category, remarks,
            inspector_id, inspector, inspection_date, status, rework_status, rework_remarks,
            reinspected_by_id, reinspected_by, reinspection_date
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
          qi,
        );
      }

      // 10. Production Issues
      const issues = [
        [
          "ISS-2026-0204", IDS.orders.ord2, "OP-CUT", "Cutting & Blanking", "Cutting & Laser Bay",
          "Material Shortage", "Material Shortage / Awaiting SCM Issue",
          "Remaining 120 kg of SS 304 4mm sheet not yet issued by SCM warehouse (SCM-REQ-904).",
          IDS.users.ps, "Meera Kulkarni", offsetIso(0, 9, 40), "Line Stoppage", "SCM Materials Desk",
          "Open", null, null, null,
        ],
        [
          "ISS-2026-0205", IDS.orders.ord4, "OP-CUT", "Cutting & Blanking", "Cutting & Laser Bay",
          "Equipment / Tooling", "Tool Wear / Setup Adjustment",
          "Fiber laser cutting head nozzle requires replacement and kerf calibration.",
          IDS.users.ps, "Meera Kulkarni", offsetIso(0, 11, 30), "High", "Floor Maintenance Team",
          "In Progress", null, null, null,
        ],
        [
          "ISS-2026-0199", IDS.orders.ord1, "OP-MCH", "CNC Machining", "CNC Machining Cell 2",
          "Quality Hold", "In-Process Quality Hold",
          "Minor taper observed on bore check during morning first-article run.",
          IDS.users.qi, "Ananya Joshi", offsetIso(-1, 10, 15), "Medium", "Meera Kulkarni",
          "Resolved", "Re-indexed CNC tool offset T04 by -0.015mm; subsequent 50 pieces passed check.",
          IDS.users.ps, offsetIso(-1, 11, 45),
        ],
      ];

      for (const iss of issues) {
        await client.query(
          `INSERT INTO production_issues (
            issue_number, order_id, operation_code, operation_name, work_centre_name,
            category, downtime_reason, description, reported_by_id, reported_by, reported_at,
            impact, assigned_owner, status, resolution_remarks, resolved_by_id, resolved_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
          iss,
        );
      }

      // 11. Finished Goods Handovers
      const handovers = [
        [
          "FGH-2026-0301", IDS.orders.ord6, "PRD-VH-A2", "Industrial Valve Housing A2", "Units",
          294, 0, 294, offsetDate(-4), IDS.users.pm, "Rohan Deshmukh",
          "Received by SCM", "SCM-GRN-7712", offsetIso(-4, 18), "Full lot palletized and accepted into SCM finished goods bay.",
        ],
        [
          "FGH-2026-0305", IDS.orders.ord1, "PRD-VH-A2", "Industrial Valve Housing A2", "Units",
          260, 0, 180, offsetDate(-1), IDS.users.ps, "Meera Kulkarni",
          "Received by SCM", "SCM-GRN-7730", offsetIso(-1, 16), "Partial batch 1 handover to support priority customer dispatch.",
        ],
        [
          "FGH-2026-0308", IDS.orders.ord3, "PRD-HM-H4", "Hydraulic Manifold Block H4", "Units",
          190, 0, 120, offsetDate(0), IDS.users.ps, "Meera Kulkarni",
          "Pending SCM Receipt", null, null, "Submitted to SCM staging; awaiting storekeeper receipt confirmation.",
        ],
        [
          "FGH-2026-0309", IDS.orders.ord2, "PRD-SB-M6", "Precision Steel Bracket M6", "Units",
          405, 0, 300, offsetDate(-1), IDS.users.pm, "Rohan Deshmukh",
          "Received by SCM", "SCM-GRN-7734", offsetIso(-1, 17), "Partial batch transferred ahead of remaining material arrival.",
        ],
      ];

      for (const ho of handovers) {
        await client.query(
          `INSERT INTO finished_goods_handovers (
            handover_ref, order_id, product_code, product_name, uom,
            accepted_qty_snapshot, previously_handed_over_qty, current_handover_qty,
            handover_date, submitted_by_id, submitted_by, scm_receipt_status,
            scm_receipt_ref, scm_received_at, remarks
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          ho,
        );
      }

      // 12. Order Audit History Events
      const historyEvents: Array<unknown[]> = [
        [IDS.orders.ord3, "PO-2026-0112", "OP-MCH", "CNC Machining", "Output Recorded", "In Progress", "In Progress", 41, IDS.users.op, "Vikram Pawar", offsetIso(0, 15, 5), "Completed batch #4 cross-drilling without tool chatter."],
        [IDS.orders.ord1, "PO-2026-0104", "OP-MCH", "CNC Machining", "Output Recorded", "In Progress", "In Progress", 65, IDS.users.ps, "Meera Kulkarni", offsetIso(0, 14, 20), "Morning shift CNC output verified on Cell 2."],
        [IDS.orders.ord4, "PO-2026-0115", "OP-CUT", "Cutting & Blanking", "Operation Paused", "In Progress", "Paused", null, IDS.users.ps, "Meera Kulkarni", offsetIso(0, 11, 30), "Paused for laser nozzle realignment and sheet replenishment check."],
        [IDS.orders.ord2, "PO-2026-0107", "OP-CUT", "Cutting & Blanking", "Operation Paused", "In Progress", "Paused", null, IDS.users.ps, "Meera Kulkarni", offsetIso(0, 9, 40), "Awaiting 120 kg SS 304 sheet from SCM (SCM-REQ-904)."],
        [IDS.orders.ord6, "PO-2026-0098", "OP-MCH", "CNC Machining", "Finished Goods Handover", "Completed", "Completed", 294, IDS.users.pm, "Rohan Deshmukh", offsetIso(-4, 17, 30), "Final accepted quantity handed over to SCM finished goods store."],
      ];

      for (const he of historyEvents) {
        await client.query(
          `INSERT INTO order_history_events (
            order_id, order_number, operation_code, operation_name, action,
            previous_status, new_status, quantity_updated, actor_id, updated_by,
            event_timestamp, remarks
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          he,
        );
      }
    }

    await client.query("COMMIT");
    console.info("Seed completed successfully.");
    console.info("Demo ERP user accounts (default password from SEED_USER_PASSWORD):");
    console.info("  - r.deshmukh@talentedge-erp.local (PRODUCTION_MANAGER)");
    console.info("  - m.kulkarni@talentedge-erp.local (PRODUCTION_SUPERVISOR)");
    console.info("  - v.pawar@talentedge-erp.local    (OPERATOR)");
    console.info("  - a.joshi@talentedge-erp.local    (QUALITY_INSPECTOR)");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await directPool.end();
  }
}

seed().catch((error: unknown) => {
  console.error("Database seeding failed", error);
  process.exitCode = 1;
});
