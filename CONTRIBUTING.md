# Contributing to the Odoo 20 Engineering Handbook

Thank you for helping grow an accurate, open-source engineering resource for **Odoo 20.0 Community Edition (CE)** developers!

You can contribute in **two ways**: right from your browser with **zero TypeScript**, or via a direct Pull Request.

---

## Ground Rules (Required for All Contributions)

1. **Odoo 20.0 Community Edition (CE) Only:** Never submit proprietary Enterprise (`EE`) code, screenshots, or Enterprise-only module workarounds.
2. **No Legacy Anti-Patterns as Solutions:** Solutions must follow verified **Odoo 20.0** APIs (for example: unified `ir.access`, `stock.move` move-level valuation instead of `stock.valuation.layer`, and `ir.access`-safe JSON-2 methods without unnecessary `.sudo()`).
3. **Attribution for OCA Content:** When referencing patterns from the **Odoo Community Association (OCA)**, use branch **`20.0`**, never copy whole addon repositories into this repo, and always include the upstream GitHub link (e.g., `https://github.com/OCA/queue/tree/20.0/queue_job`).

---

## Option A — Contribute in 2 Minutes via GitHub Issues (No Code / No Fork)

Click **[New Issue](https://github.com/jeevanism/odoo-functional-dev/issues/new/choose)** and pick a form:

- **Error Hub Traceback (`report-error-hub.yml`):** Share an Odoo 20 traceback, broken snippet, and clean fix.
- **Spot the Bug PR Challenge (`propose-pr-bug-challenge.yml`):** Submit a 5–15 line snippet hiding 1–3 realistic production bugs.
- **v20 Migration Diff (`propose-migration-diff.yml`):** Document a v19 → v20 breaking change with source proof.
- **New Lesson / Domain (`propose-domain-lesson.yml`):** Map a real ERP workflow (Functional UI steps → Python hooks & PostgreSQL tables).

Maintainers review approved issues and integrate them into the live workbench with contributor credit.

---

## Option B — Direct Pull Request (`20.0` Branch)

1. Fork `https://github.com/jeevanism/odoo-functional-dev` and branch off **`20.0`**.
2. Add or edit data using the strongly typed schemas in `odoo-techno-functional-tutorial/src/types/curriculum.ts`:
   - **Lessons:** `odoo-techno-functional-tutorial/src/data/lessonsDomainsExtra.ts` or `src/data/lessonsOca.ts` (exported in `src/data/lessons.ts`)
   - **Error Hub entries:** `odoo-techno-functional-tutorial/src/data/troubleshootingData.ts`
   - **Migration Diffs:** `odoo-techno-functional-tutorial/src/data/migrationData.ts`
   - **Model Map nodes/edges:** `odoo-techno-functional-tutorial/src/data/modelMapData.ts`
   - **Domain AST extraction specs:** `domains/*.json` (used with `scripts/extract_domain_feed.py`)
3. Validate locally with Bun before opening your PR:

```bash
cd odoo-techno-functional-tutorial
bun install
bun run lint   # runs tsc --noEmit against curriculum.ts
bun run build
```

4. Open a PR targeting branch **`20.0`**.
