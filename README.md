# Odoo 20 Engineering Handbook

**Live Workbench:** https://odoo-functional-dev.jeevz-dev.workers.dev

An interactive, source-verified **Odoo 20.0 Community Edition (CE)** learning workbench built specifically for **Odoo developers**.

Instead of isolated framework snippets or outdated v15–v18 blog posts, this platform connects **real ERP business workflows** (`sale`, `stock`, `purchase`, `stock_account`, `account`, `mrp`, `point_of_sale`, `pos_stock`) directly to **production software engineering**—helping developers write **performance-optimized, upgrade-safe, multi-module-clean custom modules**.

---

## Preview

![Odoo 20 Engineering Handbook — Hero & Live Dual-Lens Preview](screens/1.jpg)

![Odoo 20 Engineering Handbook — Engineering Curriculum Modules](screens/2.png)

---

## How This Helps Odoo Developers

* **Learn ERP Functional Flows Through an Engineering Lens:** Understand *why* core Odoo modules overlap in real businesses (Sales & Fulfillment, Warehouse & Valuation, Manufacturing & BoMs, Accounting, and POS decoupling) and *where* to hook safely without creating circular dependencies.
* **100% Odoo 20.0 Community Edition (CE) Source-Verified:** Every hook, model field, and pattern is verified directly against upstream `odoo/odoo` branch `20.0` (e.g., unified `ir.access` replacing `ir.model.access.csv` + `ir.rule`, move-level valuation + `product.value` replacing `stock.valuation.layer`, Parent Accounts `parent_id`, Material Symbols, and the JSON-2 External API).
* **Prevent Expensive Production Bugs:** Learn how to eliminate N+1 ORM loops with `_read_group()`, isolate database errors with `self.env.cr.savepoint()`, prevent concurrency crashes with `try_lock_for_update()`, and test non-admin permissions with `.with_user()` in `TransactionCase`.
* **Interactive Daily Workbench Tools:**
  * **Dual-Lens Walkthroughs:** Compare what users click in the ERP UI against the exact Python hooks and PostgreSQL tables executing underneath.
  * **Core Model Map:** Interactive SVG diagram of core CE models and bridge hooks (`_prepare_invoice()`, `_action_launch_stock_rule()`, `_create_picking()`, `_set_value()`, `_create_account_move()`).
  * **v19 → v20 Migration Matrix:** Side-by-side diffs from `odoo/upgrade_code/`.
  * **Error Hub ("Why Did This Break?"):** Searchable traceback diagnostics (`Expected singleton`, `AccessError`, `SerializationFailure`, `InFailedSqlTransaction`, `KeyError: 'stock.valuation.layer'`).
  * **Generators Workbench:** Browser-side unified `ir.access.csv` / XML builder, Live XML `<xpath>` tester, and Odoo 20 `__manifest__.py` scaffolder.
  * **ORM-to-SQL Cost Simulator & "Spot the Bug" PR Reviews:** Visualize query scaling up to 50,000 rows and practice catching subtle Odoo bugs in pull-request diffs.

---

## Repository Structure

```text
odoo-techno-functional-website/
├── odoo-techno-functional-tutorial/   # Active web app (Bun + Vite + React 19 + Tailwind CSS v4)
│   ├── src/components/                # UI views, Dual-Lens lessons, Model Map, Error Hub, Generators, Simulator
│   ├── src/data/                      # Curriculum modules, migration matrix, error diagnostics, generated flow JSON
│   └── public/                        # Machine-readable llms.txt & odoo20.cursorrules
├── domains/                           # Business-domain configs for AST extraction
├── scripts/extract_domain_feed.py     # Python AST + CSV extractor reading local odoo-20.0-ref CE source
├── ai-feeds/                          # Extracted LLM-ready CE Markdown dossiers per domain
├── screens/                           # Preview screenshots
├── odoo-functional-dev.txt            # Curriculum blueprint
└── odoo-functional-dev-arch.txt       # Product & technical architecture notes
```

---

## Run Locally with Bun

```bash
cd odoo-techno-functional-tutorial
bun install
bun run dev
```

Open `http://localhost:4321` in your browser.

To run TypeScript checks and build the production static bundle:

```bash
bun run lint
bun run build
```

---

## Contributing (Community Contributions Welcome!)

We warmly welcome contributions from the Odoo developer community! You **do not need to know TypeScript or fork the codebase** to contribute:

* **No-Code Browser Submission (Easiest):** Click **[New Issue](https://github.com/jeevanism/odoo-functional-dev/issues/new/choose)** and use one of our structured GitHub Issue Forms (`Error Hub Traceback`, `Spot the Bug PR Challenge`, `v20 Migration Diff`, or `New Lesson / Domain Proposal`).
* **Direct Pull Requests (`20.0` branch):** Add strongly typed entries in `odoo-techno-functional-tutorial/src/data/` or extraction configs in `domains/*.json` (`scripts/extract_domain_feed.py`).

See [CONTRIBUTING.md](CONTRIBUTING.md) for templates and guidelines:
1. **100% Odoo 20.0 Community Edition (CE) Only:** No proprietary Enterprise (`EE`) code or legacy v14–v19 anti-patterns as recommended solutions.
2. **Source-Verified & OCA Attributed:** Verify APIs against `odoo/odoo` (`20.0`) or link upstream OCA `20.0` repositories directly.
3. **Verify Code PRs Before Opening:** Ensure `bun run lint` and `bun run build` pass inside `odoo-techno-functional-tutorial/`.
