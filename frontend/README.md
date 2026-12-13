# TalentEdge Infinity ERP — Production Module (Frontend)

Phase 2.6 simplified UI/UX for small and medium-sized manufacturing companies, designed around one primary **Production In-charge**.

> *"Simple to understand. Easy to operate."*  
> *"Plan Smarter. Coordinate Better. Deliver with Confidence."*

## Simplified Navigation

1. **Home** (`/`) — Answers *"What do I need to do today?"* with 4 essential summaries, Pending Tasks Today with direct action buttons, and Ongoing Production Orders.
2. **My Production Orders** (`/orders` & `/orders/:orderId`) — Clean order list and guided 6-step order workflow (`Review Order` → `Update Production` → `Check Product Quality` → `Repair Products if Needed` → `Finish Production` → `Send Accepted Products to Store`), plus direct problem reporting.
3. **Quality Check** (`/quality`) — Waiting for Inspection, Inspected Products, Needs Repair, and Ready to Check Again (keeping repair completion separate from Check Again acceptance).
4. **Send to Store** (`/handover`) — Submit quality-accepted products to Store (SCM) with clear quantity availability (`Good Products − Previously Sent`).
5. **More** — Secondary navigation for:
   - **Reports** (`/reports`) — 8 operational reports, charts, and CSV export.
   - **Production Settings** (`/masters/*`) — Work Steps, Product Step Sequences, Work Areas, Quality Check Rules, Defect Reasons, and Stoppage & Status Reasons.
   - **Production Issues History** (`/issues`) — Track and resolve reported floor problems.

## Scripts

```bash
npm install
npm run typecheck
npm run build
npm run dev
```
