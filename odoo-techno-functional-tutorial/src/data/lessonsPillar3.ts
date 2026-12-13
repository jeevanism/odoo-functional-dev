import { Lesson } from '../types/curriculum';

export const PILLAR_3_LESSONS: Lesson[] = [
  {
    id: 'oo-inheritance-mro',
    number: '05',
    pillar: 'pillar-3',
    pillarLabel: 'Pillar 3 · CS & Engineering',
    title: 'Object-Oriented Inheritance & MRO',
    subtitle: 'Master _inherit vs _inherits, C3 linearization across modules, safe super() placement, and recursion guards.',
    apps: ['base', 'sale', 'mail'],
    readMinutes: 14,
    businessTrigger: {
      scenario:
        'A custom module overrides sale.order.write() to auto-tag high-value orders and synchronize a priority field—causing a RecursionError in production and silently breaking another installed module’s post-write chatter log.',
      stakeholder: 'Lead Backend Engineer',
      constraint:
        'Override must respect C3 Method Resolution Order (MRO) across arbitrary third-party modules and be strictly idempotent.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Choose the Right Inheritance Mechanism',
        functionalAction: 'Developer decides whether to add fields to an existing screen, duplicate a model, or embed a contact inside a user.',
        functionalState: 'In-place extension modifies the original table; delegation links two tables transparently (like res.users -> res.partner).',
        technicalMethod: '_inherit (Classical) | _name + _inherit (Prototype) | _inherits (Delegation)',
        technicalTables: ['ir_model', 'ir_model_fields', 'res_users', 'res_partner'],
        technicalSqlOrHook:
          'Odoo dynamically builds a composite Python class per model in the registry using Python C3 linearization based on module dependency order.',
      },
      {
        stepNumber: 2,
        title: 'Pre-processing vs Post-processing around super()',
        functionalAction: 'User saves a Sales Order with an updated commitment date or total.',
        functionalState: 'Normalized input values are saved first, and side effects run only after database writes succeed.',
        technicalMethod: 'res = super().write(vals)',
        technicalTables: ['sale_order'],
        technicalSqlOrHook:
          'Mutate a shallow copy of vals BEFORE super().write(vals); trigger secondary writes or notifications AFTER super() with a context recursion guard.',
      },
      {
        stepNumber: 3,
        title: 'Preventing Infinite write() Loops',
        functionalAction: 'An automated priority sync updates the same record when amount_total crosses $50,000.',
        functionalState: 'Priority updates cleanly once without crashing the server with RecursionError.',
        technicalMethod: 'self.with_context(skip_priority_sync=True).write(...)',
        technicalTables: ['sale_order'],
        technicalSqlOrHook:
          'Check if self.env.context.get("skip_priority_sync") before re-entering write(), or prefer a stored @api.depends computed field whenever possible.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'base_model',
          label: 'Base Model (sale)',
          model: 'sale.order',
          table: 'sale_order',
          role: 'Core write() definition at bottom of MRO chain',
          keyFields: ['name', 'state', 'partner_id'],
        },
        {
          id: 'module_a',
          label: 'Bridge Module (sale_stock)',
          model: 'sale.order (_inherit)',
          table: 'sale_order',
          role: 'Middle MRO layer updating warehouse state on write',
          keyFields: ['warehouse_id', 'picking_policy'],
        },
        {
          id: 'custom_mod',
          label: 'Custom Module',
          model: 'sale.order (_inherit)',
          table: 'sale_order',
          role: 'Top MRO layer—must preserve super() return value & context guard',
          keyFields: ['x_priority_tier'],
        },
      ],
      edges: [
        {
          from: 'custom_mod',
          to: 'module_a',
          label: 'super().write(vals)',
          bridgeModule: 'Python C3 MRO',
          hookMethod: 'super().write(vals)',
          explanation:
            'Every layer must call super() and return its result; omitting super() or swallowing vals breaks every downstream module in the registry.',
        },
        {
          from: 'module_a',
          to: 'base_model',
          label: 'Core ORM Persistence',
          bridgeModule: 'odoo.models.BaseModel',
          hookMethod: 'BaseModel.write()',
          explanation:
            'Executes SQL UPDATE, invalidates cache, and schedules recomputation for dependent stored fields.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Recursive & MRO-Breaking write()',
      naiveFile: 'models/sale_order_naive.py',
      naiveLanguage: 'python',
      naiveCode: `class SaleOrder(models.Model):
    _inherit = "sale.order"

    def write(self, vals):
        # Pitfall 1: Mutates caller's dict in-place
        if "note" in vals:
            vals["note"] = vals["note"].strip()
        super().write(vals)  # Pitfall 2: Drops return value!
        # Pitfall 3: Calls self.write() unconditionally -> infinite RecursionError!
        for order in self:
            if order.amount_total > 50000:
                order.write({"x_priority_tier": "vip"})
        return True`,
      naivePitfalls: [
        'Mutating the caller’s vals dictionary in-place can cause subtle bugs when callers reuse vals across records.',
        'Calling order.write() inside write() without a context guard causes RecursionError.',
        'Returning hardcoded True instead of super()’s return value violates Liskov substitution across the MRO.',
      ],
      engineeredTitle: 'Idempotent, MRO-Safe Override with Guard',
      engineeredFile: 'models/sale_order_mro.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import fields, models


class SaleOrder(models.Model):
    _inherit = "sale.order"

    x_priority_tier = fields.Selection(
        [("standard", "Standard"), ("vip", "VIP")],
        default="standard",
    )

    def write(self, vals):
        # 1. Pre-processing on a shallow copy (never mutate caller's dict)
        clean_vals = dict(vals)
        if isinstance(clean_vals.get("note"), str):
            clean_vals["note"] = clean_vals["note"].strip()

        # 2. Preserve MRO chain and return value
        res = super().write(clean_vals)

        # 3. Post-processing with explicit recursion guard & delta check
        if not self.env.context.get("skip_vip_sync"):
            to_promote = self.filtered(
                lambda o: o.amount_total > 50000 and o.x_priority_tier != "vip"
            )
            if to_promote:
                to_promote.with_context(skip_vip_sync=True).write(
                    {"x_priority_tier": "vip"}
                )
        return res`,
      engineeredWins: [
        'Copies vals before normalizing so upstream callers remain unaffected.',
        'Checks both the context flag AND whether x_priority_tier actually changed, avoiding redundant SQL UPDATEs.',
        'Returns super().write(clean_vals) intact for full multi-module MRO compatibility.',
      ],
    },
    sandbox: {
      prompt:
        'You want to create a brand-new database table custom.warranty that reuses all fields and methods of mail.thread without modifying mail.thread itself. Which inheritance pattern applies?',
      options: [
        {
          id: 'opt-a',
          label: 'Prototype / Mixin Inheritance: _name = "custom.warranty" + _inherit = ["mail.thread"]',
          codePreview: 'class CustomWarranty(models.Model):\n    _name = "custom.warranty"\n    _inherit = ["mail.thread"]',
          isCorrect: true,
          feedback:
            'Correct. Declaring both _name and _inherit creates a new model table (custom_warranty) while inheriting the mixin’s fields and methods.',
        },
        {
          id: 'opt-b',
          label: 'Classical Extension: _inherit = "mail.thread" (no _name)',
          codePreview: 'class CustomWarranty(models.Model):\n    _inherit = "mail.thread"',
          isCorrect: false,
          feedback:
            'Incorrect. Omitting _name extends mail.thread in-place across every model that uses chatter.',
        },
        {
          id: 'opt-c',
          label: 'Delegation Inheritance: _inherits = {"mail.thread": "thread_id"}',
          codePreview: '_inherits = {"mail.thread": "thread_id"}',
          isCorrect: false,
          feedback:
            'Incorrect. _inherits requires a concrete stored model with a Many2one FK (like res.partner), not an AbstractModel like mail.thread.',
        },
      ],
      verificationTitle: 'Idempotency & Recursion Guard Test',
      verificationFile: 'tests/test_sale_mro.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestSaleMRO(TransactionCase):
    def test_vip_sync_does_not_recurse(self):
        partner = self.env["res.partner"].create({"name": "Commercial Buyer"})
        so = self.env["sale.order"].create({"partner_id": partner.id})
        # Updating note triggers write(); must complete without RecursionError
        so.write({"note": "  Urgent delivery  "})
        self.assertEqual(so.note, "Urgent delivery")`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_sale_mro --test-tags /custom_sale_mro:TestSaleMRO --stop-after-init',
      companionPath: 'odoo20-atlas-companion/pillar3/custom_sale_mro',
    },
    prChallenge: {
      title: 'Inheritance & Recursion Guard Review',
      scenario: 'A junior developer overrode write() on sale.order. Click the lines that cause infinite recursion or break MRO.',
      lines: [
        { lineNumber: 1, code: 'def write(self, vals):', kind: 'add' },
        {
          lineNumber: 2,
          code: '    res = super().write(vals)',
          kind: 'add',
        },
        {
          lineNumber: 3,
          code: '    if "client_order_ref" in vals:',
          kind: 'add',
        },
        {
          lineNumber: 4,
          code: '        self.write({"x_priority": vals["client_order_ref"][:10]})',
          kind: 'add',
          bug: {
            title: 'Unguarded Recursive write() Infinite Loop',
            impact: 'Wait—if any downstream override re-writes client_order_ref or omits a context flag, write() recurses until RecursionError.',
            fix: 'Guard with if not self.env.context.get("skip_priority_sync"): and call self.with_context(skip_priority_sync=True).write(...).',
          },
        },
        { lineNumber: 5, code: '    return res', kind: 'add' },
      ],
    },
    keyTakeaways: [
      'Use _inherit alone to extend existing models, _name + _inherit to compose mixins/clones, and _inherits for table-level delegation.',
      'Always copy vals before pre-processing, call super(), and guard post-write self.write() calls with a context flag.',
      'When a field is purely derived from other fields, prefer @api.depends(store=True) over overriding write().',
    ],
  },
  {
    id: 'orm-db-performance',
    number: '06',
    pillar: 'pillar-3',
    pillarLabel: 'Pillar 3 · CS & Engineering',
    title: 'Relational DB Design & ORM Performance',
    subtitle: 'Eliminate N+1 queries, replace O(N) Python filtering with _read_group(), and apply btree/trigram indexes wisely.',
    apps: ['base', 'sale', 'account'],
    readMinutes: 15,
    showOrmSimulator: true,
    businessTrigger: {
      scenario:
        'A customer lifetime-value dashboard times out after 60 seconds once the database grows past 50,000 invoices, firing 12,000+ SQL queries on a single page load.',
      stakeholder: 'VP of Engineering',
      constraint:
        'Must compute totals across 50,000+ rows in under 150ms, preserve ORM security boundaries, and index high-cardinality search fields.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Understanding ORM Prefetching vs N+1 Traps',
        functionalAction: 'User opens a list view showing 80 customers along with a computed lifetime spend column.',
        functionalState: 'With proper prefetching, the list renders in ~60ms; with N+1 queries, it stalls for 15+ seconds.',
        technicalMethod: 'Recordset batching vs search()/browse() inside a for loop',
        technicalTables: ['res_partner', 'account_move'],
        technicalSqlOrHook:
          'Calling self.env["account.move"].search(...) inside `for partner in self:` breaks Odoo prefetching and fires N separate SQL round-trips.',
      },
      {
        stepNumber: 2,
        title: 'SQL Aggregation with _read_group()',
        functionalAction: 'Compute method sums posted invoice totals per customer in one database pass.',
        functionalState: 'PostgreSQL computes the GROUP BY sum natively instead of loading 50,000 Python model objects.',
        technicalMethod: 'self.env["account.move"]._read_group(domain, groupby, aggregates)',
        technicalTables: ['account_move'],
        technicalSqlOrHook:
          'SELECT partner_id, SUM(amount_total_signed) FROM account_move WHERE partner_id IN (...) GROUP BY partner_id;',
      },
      {
        stepNumber: 3,
        title: 'Indexing & compute_sudo Trade-offs',
        functionalAction: 'Sales reps filter customers by external ERP code or partial company reference.',
        functionalState: 'Exact lookups use index="btree"; fast ILIKE substring search uses index="trigram".',
        technicalMethod: 'fields.Char(index="trigram") & store=True + compute_sudo=True',
        technicalTables: ['res_partner'],
        technicalSqlOrHook:
          'Use compute_sudo=True carefully when non-accounting users trigger stored totals on restricted invoice rows—never leak restricted details in error messages.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'python_loop',
          label: 'Recordset Compute (80 partners)',
          model: 'res.partner',
          table: 'res_partner',
          role: 'Single batched compute invocation for visible records',
          keyFields: ['id', 'x_external_ref', 'x_lifetime_revenue'],
        },
        {
          id: 'sql_group',
          label: 'PostgreSQL GROUP BY',
          model: 'account.move._read_group()',
          table: 'account_move',
          role: '1 SQL query aggregates all 80 partners in O(log N) indexed scan',
          keyFields: ['partner_id', 'state', 'move_type', 'amount_total_signed'],
        },
        {
          id: 'hash_map',
          label: 'O(1) Dict Assignment',
          model: 'dict(grouped)',
          table: 'ORM Cache',
          role: 'Assigns totals back to each partner in O(1) lookup time',
          keyFields: ['x_lifetime_revenue'],
        },
      ],
      edges: [
        {
          from: 'python_loop',
          to: 'sql_group',
          label: '1 Batched Query (vs 80 N+1)',
          bridgeModule: 'odoo.models.BaseModel',
          hookMethod: '_read_group(domain, ["partner_id"], ["amount_total_signed:sum"])',
          explanation:
            'Replaces N separate search() queries and O(N*M) Python .filtered() scans with one SQL GROUP BY.',
        },
        {
          from: 'sql_group',
          to: 'hash_map',
          label: 'O(1) Dictionary Mapping',
          bridgeModule: 'Python dict / recordset ops',
          hookMethod: 'totals.get(partner, 0.0)',
          explanation:
            'Using Python dicts or recordset set operations (|, &, -) avoids nested quadratic loops.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'N+1 Query & O(N) Python Filter Trap',
      naiveFile: 'models/partner_ltv_naive.py',
      naiveLanguage: 'python',
      naiveCode: `class ResPartner(models.Model):
    _inherit = "res.partner"

    x_lifetime_revenue = fields.Monetary(compute="_compute_ltv")

    def _compute_ltv(self):
        # Pitfall 1: Runs a fresh SQL query for EVERY partner in self (N+1)!
        # Pitfall 2: Loads every invoice record into memory just to sum a float
        for partner in self:
            all_moves = self.env["account.move"].search([
                ("partner_id", "=", partner.id)
            ])
            posted = all_moves.filtered(
                lambda m: m.state == "posted" and m.move_type == "out_invoice"
            )
            partner.x_lifetime_revenue = sum(posted.mapped("amount_total_signed"))`,
      naivePitfalls: [
        'Fires N separate SELECT queries for N partners (N+1 query storm).',
        'Fetches draft/cancelled moves and filters in Python instead of pushing predicates to SQL.',
        'Breaks for sales reps without Accounting read permissions when compute_sudo is omitted.',
      ],
      engineeredTitle: 'Single-Query _read_group() + Proper Indexing',
      engineeredFile: 'models/partner_ltv_fast.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import api, fields, models


class ResPartner(models.Model):
    _inherit = "res.partner"

    # Use trigram index for fast ILIKE partial searches on external codes
    x_external_ref = fields.Char(string="External Code", index="trigram")

    x_lifetime_revenue = fields.Monetary(
        string="Lifetime Revenue",
        currency_field="currency_id",
        compute="_compute_x_lifetime_revenue",
        store=True,
        compute_sudo=True,  # Safe: stores aggregate total only, no invoice detail leak
    )

    @api.depends("invoice_ids.state", "invoice_ids.amount_total_signed")
    def _compute_x_lifetime_revenue(self):
        # 1 single SQL GROUP BY for the entire batch of partners
        grouped = self.env["account.move"]._read_group(
            domain=[
                ("partner_id", "in", self.ids),
                ("state", "=", "posted"),
                ("move_type", "=", "out_invoice"),
            ],
            groupby=["partner_id"],
            aggregates=["amount_total_signed:sum"],
        )
        totals_by_partner = {partner: total for partner, total in grouped}
        for partner in self:
            partner.x_lifetime_revenue = totals_by_partner.get(partner, 0.0)`,
      engineeredWins: [
        'Reduces 80+ SQL queries down to exactly 1 indexed PostgreSQL GROUP BY query.',
        'Adds index="trigram" for fast substring filtering on high-cardinality codes.',
        'Uses store=True + compute_sudo=True so list views sort and filter instantaneously in SQL.',
      ],
    },
    sandbox: {
      prompt:
        'You need to check whether each of 5,000 sale.order.line records belongs to a set of 1,000 promotional products. Which pattern gives O(1) lookup performance without N+1 queries?',
      options: [
        {
          id: 'opt-a',
          label: 'Use a set of IDs (promo_ids = set(promos.ids)) or recordset intersection (&)',
          codePreview: 'promo_ids = set(promos.ids)\nmatched = lines.filtered(lambda l: l.product_id.id in promo_ids)',
          isCorrect: true,
          feedback:
            'Correct. Hash-based set lookups and Odoo recordset set operators (|, &, -) execute in O(1) per membership test instead of O(M) linear scans.',
        },
        {
          id: 'opt-b',
          label: 'Call self.env["product.product"].browse(line.product_id.id) inside a loop',
          codePreview: 'for line in lines:\n    p = self.env["product.product"].browse(line.product_id.id)',
          isCorrect: false,
          feedback:
            'Incorrect. Calling browse(single_id) inside a loop destroys Odoo’s prefetch set, triggering individual SELECT queries.',
        },
        {
          id: 'opt-c',
          label: 'Search the database inside the loop for every line',
          codePreview: 'for line in lines:\n    self.env["product.product"].search([("id", "=", line.product_id.id)])',
          isCorrect: false,
          feedback:
            'Incorrect. That produces 5,000 SQL round-trips (classic N+1 trap).',
        },
      ],
      verificationTitle: 'Query Count Assertion Test (assertQueryCount)',
      verificationFile: 'tests/test_ltv_query_count.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestPartnerLTVPerformance(TransactionCase):
    def test_compute_ltv_uses_constant_queries(self):
        partners = self.env["res.partner"].create(
            [{"name": f"Client {i}"} for i in range(25)]
        )
        # Ensure recomputing 25 partners executes O(1) queries, not 25+
        with self.assertQueryCount(5):
            partners._compute_x_lifetime_revenue()`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_partner_ltv --test-tags /custom_partner_ltv:TestPartnerLTVPerformance --stop-after-init',
      companionPath: 'odoo20-atlas-companion/pillar3/custom_partner_ltv',
    },
    prChallenge: {
      title: 'High-Volume ORM Performance Audit',
      scenario: 'This dashboard method timed out on a 50,000-order database. Click the performance bugs.',
      lines: [
        { lineNumber: 1, code: 'def _compute_total_invoiced(self):', kind: 'context' },
        {
          lineNumber: 2,
          code: '    all_moves = self.env["account.move"].search([("state", "=", "posted")])',
          kind: 'add',
          bug: {
            title: 'Unbounded Search Loads Whole Table Into Memory',
            impact: 'Fetches every posted move across the database instead of scoping to self.ids and aggregating in SQL.',
            fix: 'Scope domain to ("partner_id", "in", self.ids) and aggregate via _read_group().',
          },
        },
        {
          lineNumber: 3,
          code: '    for partner in self:',
          kind: 'add',
        },
        {
          lineNumber: 4,
          code: '        partner.total = sum(all_moves.filtered(lambda m: m.partner_id == partner).mapped("amount_total"))',
          kind: 'add',
          bug: {
            title: 'O(N * M) Python filtered() Inside Loop',
            impact: 'Scans all_moves in Python on every partner iteration instead of a single PostgreSQL GROUP BY.',
            fix: 'Use self.env["account.move"]._read_group(..., groupby=["partner_id"], aggregates=["amount_total:sum"]).',
          },
        },
      ],
    },
    keyTakeaways: [
      'Never call search() or single-ID browse() inside a Python loop over recordsets.',
      'Push filtering and aggregation to PostgreSQL using search() and _read_group().',
      'Guard performance regressions in CI with self.assertQueryCount() inside TransactionCase.',
    ],
  },
  {
    id: 'transactions-locking',
    number: '07',
    pillar: 'pillar-3',
    pillarLabel: 'Pillar 3 · CS & Engineering',
    title: 'Transactions, Savepoints & Row Locking',
    subtitle: 'Prevent InFailedSqlTransaction cursor corruption with savepoints and defeat deadlocks with lock_for_update().',
    apps: ['base', 'stock', 'account'],
    readMinutes: 13,
    businessTrigger: {
      scenario:
        'During Black Friday flash sales, concurrent API workers reserving the same SKU hit PostgreSQL SerializationFailure crashes—and a batch webhook processor aborts the entire transaction whenever one bad payload triggers an IntegrityError.',
      stakeholder: 'Site Reliability Engineer',
      constraint:
        'Partial batch failures must isolate cleanly without calling cr.commit() inside HTTP request paths, and stock counters must serialize safely.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'One HTTP Request = One ACID Transaction',
        functionalAction: 'User clicks Confirm on an order that creates a picking, reserves stock, and posts a message.',
        functionalState: 'Either every database change succeeds together, or everything rolls back cleanly if an error is raised.',
        technicalMethod: 'self.env.cr (PostgreSQL cursor managed by Odoo WSGI/Cron wrapper)',
        technicalTables: ['sale_order', 'stock_picking'],
        technicalSqlOrHook:
          'Calling self.env.cr.commit() mid-request breaks atomicity: if a later module raises UserError, earlier writes are permanently orphaned!',
      },
      {
        stepNumber: 2,
        title: 'Isolating Expected Exceptions with Savepoints',
        functionalAction: 'A batch importer processes 50 incoming EDI orders; order #17 has a duplicate external reference.',
        functionalState: 'Order #17 logs an error on its queue record while orders #1–16 and #18–50 still succeed.',
        technicalMethod: 'with self.env.cr.savepoint():',
        technicalTables: ['x_edi_queue', 'sale_order'],
        technicalSqlOrHook:
          'Catching psycopg2.IntegrityError WITHOUT a savepoint leaves PostgreSQL in InFailedSqlTransaction state for every subsequent query.',
      },
      {
        stepNumber: 3,
        title: 'Row-Level Locking Against Concurrent Updates',
        functionalAction: 'Two checkout workers simultaneously claim the last 3 units of a limited-edition SKU.',
        functionalState: 'Worker B either waits cleanly or fails fast with a friendly retryable message instead of deadlocking.',
        technicalMethod: 'recordset.lock_for_update() (SELECT ... FOR UPDATE NOWAIT)',
        technicalTables: ['stock_quant', 'ir_sequence'],
        technicalSqlOrHook:
          'Acquire locks in deterministic ID order (records.sorted("id").lock_for_update()) to mathematically prevent AB-BA deadlocks.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'tx_begin',
          label: 'Request Transaction',
          model: 'self.env.cr',
          table: 'PostgreSQL TX',
          role: 'Outer ACID boundary managed automatically by Odoo',
          keyFields: ['savepoint()', 'flush_all()'],
        },
        {
          id: 'row_lock',
          label: 'Deterministic Row Lock',
          model: 'records.sorted("id").lock_for_update()',
          table: 'stock_quant',
          role: 'Serializes concurrent mutations in consistent ID order',
          keyFields: ['id', 'quantity', 'reserved_quantity'],
        },
        {
          id: 'savepoint',
          label: 'Sub-Transaction Savepoint',
          model: 'with self.env.cr.savepoint():',
          table: 'SAVEPOINT sp_1',
          role: 'Rolls back only the failed unit while keeping cursor healthy',
          keyFields: ['rollback to savepoint'],
        },
      ],
      edges: [
        {
          from: 'tx_begin',
          to: 'row_lock',
          label: 'Acquire Sorted Lock',
          bridgeModule: 'odoo.models.BaseModel',
          hookMethod: 'lock_for_update(allow_referencing=False)',
          explanation:
            'Always sort by ID before locking multiple rows so two concurrent workers never acquire locks in opposite orders.',
        },
        {
          from: 'row_lock',
          to: 'savepoint',
          label: 'Safe Error Isolation',
          bridgeModule: 'odoo.sql_db.Cursor',
          hookMethod: 'with self.env.cr.savepoint():',
          explanation:
            'Protects the outer transaction cursor from entering InFailedSqlTransaction when catching SQL or ORM exceptions.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Broken try/except & Forbidden cr.commit()',
      naiveFile: 'models/edi_batch_naive.py',
      naiveLanguage: 'python',
      naiveCode: `def process_edi_batch(self):
    for item in self:
        try:
            self._import_single_order(item)
            # Pitfall 1: Manual commit breaks Odoo's test TransactionCase & atomicity!
            self.env.cr.commit()
        except Exception as err:
            # Pitfall 2: Without a savepoint, if SQL failed above,
            # the next write() crashes with InFailedSqlTransaction!
            item.write({"state": "error", "error_msg": str(err)})`,
      naivePitfalls: [
        'Calling self.env.cr.commit() breaks TransactionCase rollbacks and leaves partial state on crashes.',
        'Catching broad Exception after a SQL error without a savepoint leaves the PostgreSQL cursor aborted.',
        'Locking rows in arbitrary order invites AB-BA database deadlocks under concurrency.',
      ],
      engineeredTitle: 'Savepoint Isolation + Deterministic Row Locking',
      engineeredFile: 'models/edi_batch_safe.py',
      engineeredLanguage: 'python',
      engineeredCode: `import logging
from psycopg2 import OperationalError
from odoo import _, models
from odoo.exceptions import UserError

_logger = logging.getLogger(__name__)


class EdiOrderQueue(models.Model):
    _name = "custom.edi.queue"
    _description = "EDI Import Queue"

    def process_edi_batch(self):
        # 1. Lock queue rows in deterministic ID order to prevent deadlocks
        ordered = self.sorted("id")
        try:
            ordered.lock_for_update()
        except OperationalError:
            raise UserError(_("This batch is already being processed by another worker."))

        # 2. Isolate each item inside a PostgreSQL savepoint (no cr.commit()!)
        for item in ordered:
            try:
                with self.env.cr.savepoint():
                    self._import_single_order(item)
                    item.write({"state": "done", "error_msg": False})
            except Exception as err:
                _logger.warning("EDI item %s failed: %s", item.id, err)
                # Cursor is clean because savepoint rolled back only the inner block
                item.write({"state": "error", "error_msg": str(err)})`,
      engineeredWins: [
        'Deterministic ID sorting before lock_for_update() eliminates AB-BA deadlocks.',
        'with self.env.cr.savepoint(): keeps PostgreSQL cursor healthy after SQL errors.',
        'Zero manual cr.commit() calls—fully compatible with Odoo WSGI request transactions and TransactionCase.',
      ],
    },
    sandbox: {
      prompt:
        'A scheduled sync catches psycopg2.IntegrityError when inserting a duplicate record, then immediately runs log.write({"status": "failed"}). It crashes with InFailedSqlTransaction. Why?',
      options: [
        {
          id: 'opt-a',
          label: 'The failing insert was not wrapped inside with self.env.cr.savepoint():',
          codePreview: 'with self.env.cr.savepoint():\n    self.env["sale.order"].create(vals)',
          isCorrect: true,
          feedback:
            'Correct. Once PostgreSQL aborts a statement, it refuses all further commands in that transaction until a savepoint rollback (or full rollback) occurs.',
        },
        {
          id: 'opt-b',
          label: 'You forgot to call self.env.cr.commit() inside the except block',
          codePreview: 'except IntegrityError:\n    self.env.cr.commit()',
          isCorrect: false,
          feedback:
            'Incorrect. Committing an aborted transaction actually rolls back everything done prior in the request—and manual commits are an anti-pattern.',
        },
        {
          id: 'opt-c',
          label: 'Odoo does not support catching IntegrityError in Python',
          codePreview: '# Cannot catch psycopg2 errors',
          isCorrect: false,
          feedback:
            'Incorrect. You can catch psycopg2 errors cleanly as long as the risky block runs inside a savepoint.',
        },
      ],
      verificationTitle: 'Savepoint Recovery Test',
      verificationFile: 'tests/test_savepoint_recovery.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestSavepointIsolation(TransactionCase):
    def test_cursor_remains_usable_after_savepoint_error(self):
        try:
            with self.env.cr.savepoint():
                self.env.cr.execute("SELECT 1 / 0")
        except Exception:
            pass
        # Cursor must still execute queries cleanly after savepoint rollback
        self.env.cr.execute("SELECT 1")
        self.assertEqual(self.env.cr.fetchone()[0], 1)`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_edi_queue --test-tags /custom_edi_queue:TestSavepointIsolation --stop-after-init',
      companionPath: 'odoo20-atlas-companion/pillar3/custom_edi_queue',
    },
    prChallenge: {
      title: 'Transaction & Cursor Safety Review',
      scenario: 'Review this batch processor for PostgreSQL cursor and locking safety. Click the buggy lines.',
      lines: [
        { lineNumber: 1, code: 'for rec in records:', kind: 'context' },
        { lineNumber: 2, code: '    try:', kind: 'add' },
        {
          lineNumber: 3,
          code: '        rec._sync_external_payload()',
          kind: 'add',
          bug: {
            title: 'Missing Savepoint Before Catching DB/Runtime Errors',
            impact: 'If _sync_external_payload() raises a PostgreSQL IntegrityError/SerializationFailure, catching Exception leaves cr aborted (InFailedSqlTransaction).',
            fix: 'Wrap inside with self.env.cr.savepoint(): before catching specific exceptions.',
          },
        },
        {
          lineNumber: 4,
          code: '        self.env.cr.commit()',
          kind: 'add',
          bug: {
            title: 'Forbidden cr.commit() Inside Business Logic',
            impact: 'Breaks TransactionCase test rollbacks and commits half-finished request transactions.',
            fix: 'Remove cr.commit(); rely on Odoo’s request/cron transaction boundary.',
          },
        },
        { lineNumber: 5, code: '    except Exception as err:', kind: 'add' },
        { lineNumber: 6, code: '        rec.state = "error"', kind: 'add' },
      ],
    },
    keyTakeaways: [
      'Never call self.env.cr.commit() inside standard ORM methods or HTTP controllers.',
      'Wrap any try/except around ORM/SQL operations in with self.env.cr.savepoint():.',
      'Sort recordsets by ID before calling lock_for_update() to prevent deadlocks.',
    ],
  },
  {
    id: 'resilient-xml-owl',
    number: '08',
    pillar: 'pillar-3',
    pillarLabel: 'Pillar 3 · CS & Engineering',
    title: 'Resilient UI & Frontend Engineering (XML & Owl)',
    subtitle: 'Write upgrade-safe XPath selectors, migrate to Material Symbols, and leverage Odoo 20 synced Many2one patterns.',
    apps: ['web', 'sale'],
    readMinutes: 12,
    businessTrigger: {
      scenario:
        'Every Odoo minor upgrade breaks three custom Sales Order form views because their XPaths target positional divs (//sheet/group/group[2]/div[3]), and custom Owl widgets still emit legacy Font Awesome fa- classes.',
      stakeholder: 'Frontend & UX Engineer',
      constraint:
        'Views must anchor strictly to semantic names/fields, adopt Odoo 20 Material Symbols, and stay fast on 10,000+ row Many2one dropdowns.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Semantic XPath Anchoring',
        functionalAction: 'Custom "Contract Reference" field appears neatly right below the Customer field on Sales Orders.',
        functionalState: 'Survives Odoo core layout redesigns even if wrapper divs or columns shift.',
        technicalMethod: '<xpath expr="//field[@name=\'partner_id\']" position="after">',
        technicalTables: ['ir_ui_view'],
        technicalSqlOrHook:
          'Anchor on unique field[@name], page[@name], or button[@name] attributes—never positional paths like div[3]/group[2].',
      },
      {
        stepNumber: 2,
        title: 'Material Symbols Replacing Font Awesome (Odoo 20)',
        functionalAction: 'Stat buttons and custom Owl toolbar controls display crisp Material Symbols icons.',
        functionalState: 'Consistent v20 iconography across form headers, smart buttons, and custom Owl components.',
        technicalMethod: 'Material Symbols classes / icon props replacing legacy fa-*',
        technicalTables: ['ir_ui_view', 'ir_asset'],
        technicalSqlOrHook:
          'Audit all XML views and Owl QWeb templates for legacy fa- classes and migrate to Odoo 20 Material Symbols.',
      },
      {
        stepNumber: 3,
        title: 'Synced Many2one & Offline Record Patterns in Owl',
        functionalAction: 'Users pick products and create draft lines instantaneously on sluggish mobile networks.',
        functionalState: 'Odoo 20 optimizes Many2one backend syncing and supports resilient offline-friendly Owl state updates.',
        technicalMethod: 'useService("orm") & standard Many2OneField props',
        technicalTables: ['product_product'],
        technicalSqlOrHook:
          'Avoid custom unthrottled RPCs on every keystroke; extend standard Many2OneField and leverage synced name_search endpoints.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'parent_view',
          label: 'Parent View (sale.view_order_form)',
          model: 'ir.ui.view',
          table: 'ir_ui_view',
          role: 'Core XML arch parsed into an lxml tree',
          keyFields: ['arch_db', 'inherit_id', 'priority'],
        },
        {
          id: 'xpath_patch',
          label: 'Semantic XPath Patch',
          model: 'ir.ui.view (child)',
          table: 'ir_ui_view',
          role: 'Targets field[@name] or page[@name] safely',
          keyFields: ['expr', 'position'],
        },
        {
          id: 'owl_mount',
          label: 'Owl Component Tree',
          model: 'FormRenderer / Many2OneField',
          table: 'Browser DOM',
          role: 'Renders compiled QWeb + Material Symbols + synced Many2one',
          keyFields: ['props.record', 'useService("orm")'],
        },
      ],
      edges: [
        {
          from: 'parent_view',
          to: 'xpath_patch',
          label: 'lxml Arch Merge',
          bridgeModule: 'base (ir.ui.view)',
          hookMethod: 'apply_inheritance_specs()',
          explanation:
            'Odoo applies child views in priority order. Semantic anchors avoid silent misplacement or missing-node crashes.',
        },
        {
          from: 'xpath_patch',
          to: 'owl_mount',
          label: 'Compiled QWeb & Assets',
          bridgeModule: 'web (Owl)',
          hookMethod: 'web.assets_backend',
          explanation:
            'Merged XML arch is compiled into Owl templates with Material Symbols and reactive record state.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Brittle Positional XPath & Legacy fa- Icons',
      naiveFile: 'views/sale_order_fragile.xml',
      naiveLanguage: 'xml',
      naiveCode: `<record id="view_order_form_fragile" model="ir.ui.view">
    <field name="name">sale.order.form.fragile</field>
    <field name="model">sale.order</field>
    <field name="inherit_id" ref="sale.view_order_form"/>
    <field name="arch" type="xml">
        <!-- Pitfall 1: Breaks immediately if any module inserts a div or group! -->
        <xpath expr="//sheet/group/group[1]/div[2]" position="after">
            <field name="x_contract_ref"/>
        </xpath>
        <!-- Pitfall 2: Legacy Font Awesome icon in Odoo 20 -->
        <xpath expr="//div[@name='button_box']" position="inside">
            <button type="object" name="action_view_contract" class="oe_stat_button" icon="fa-file-text-o">
                <span>Contract</span>
            </button>
        </xpath>
    </field>
</record>`,
      naivePitfalls: [
        'Positional selectors like group[1]/div[2] break whenever core or another third-party module edits the form.',
        'Legacy fa-* icon classes clash with Odoo 20’s Material Symbols icon system.',
        'Missing explicit name attribute on injected elements makes it harder for downstream modules to extend yours.',
      ],
      engineeredTitle: 'Defensive Semantic XPath & Odoo 20 Material Symbols',
      engineeredFile: 'views/sale_order_resilient.xml',
      engineeredLanguage: 'xml',
      engineeredCode: `<record id="view_order_form_resilient" model="ir.ui.view">
    <field name="name">sale.order.form.resilient</field>
    <field name="model">sale.order</field>
    <field name="inherit_id" ref="sale.view_order_form"/>
    <field name="arch" type="xml">
        <!-- Anchor directly on semantic field name -->
        <xpath expr="//field[@name='partner_id']" position="after">
            <field name="x_contract_ref" placeholder="e.g. CTR-2026-001"/>
        </xpath>

        <!-- Use named container + Odoo 20 Material Symbols iconography -->
        <xpath expr="//div[@name='button_box']" position="inside">
            <button
                name="action_view_contract"
                type="object"
                class="oe_stat_button"
                invisible="not x_contract_ref">
                <span class="material-symbols-outlined o_button_icon" aria-hidden="true">description</span>
                <div class="o_stat_info">
                    <span class="o_stat_text">Contract</span>
                </div>
            </button>
        </xpath>
    </field>
</record>`,
      engineeredWins: [
        'Anchors strictly to semantic field[@name="partner_id"] and div[@name="button_box"].',
        'Uses Odoo 20 Material Symbols and modern inline invisible expressions (no legacy attrs).',
        'Easy to validate in our interactive XPath Live Tester tool.',
      ],
    },
    sandbox: {
      prompt:
        'Which XPath expression is the most upgrade-safe way to insert a custom field right after the Payment Terms field on sale.view_order_form?',
      options: [
        {
          id: 'opt-a',
          label: '//field[@name="payment_term_id"] with position="after"',
          codePreview: '<xpath expr="//field[@name=\'payment_term_id\']" position="after">\n    <field name="x_contract_ref"/>\n</xpath>',
          isCorrect: true,
          feedback:
            'Correct. Anchoring directly on the semantic field name survives column restructures and third-party module additions.',
        },
        {
          id: 'opt-b',
          label: '//sheet/group[1]/group[2]/field[4] with position="after"',
          codePreview: '<xpath expr="//sheet/group[1]/group[2]/field[4]" position="after">',
          isCorrect: false,
          feedback:
            'Incorrect. Positional indices break as soon as another module adds or reorders fields in that group.',
        },
        {
          id: 'opt-c',
          label: '//form//div[3] with position="inside"',
          codePreview: '<xpath expr="//form//div[3]" position="inside">',
          isCorrect: false,
          feedback:
            'Incorrect. Bare positional div[3] is extremely fragile and ambiguous across form sections.',
        },
      ],
      verificationTitle: 'View Validation Check',
      verificationFile: 'tests/test_view_inheritance.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestResilientViews(TransactionCase):
    def test_sale_form_view_compiles_cleanly(self):
        # Forces full XPath merge and RelaxNG schema validation
        view = self.env["sale.order"].get_view(view_type="form")
        self.assertIn("x_contract_ref", view["arch"])`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_sale_ui --test-tags /custom_sale_ui:TestResilientViews --stop-after-init',
      companionPath: 'odoo20-atlas-companion/pillar3/custom_sale_ui',
    },
    keyTakeaways: [
      'Always anchor XPaths on semantic name attributes (field[@name], page[@name], button[@name]), never positional indices.',
      'Migrate legacy Font Awesome fa-* classes to Odoo 20 Material Symbols across XML views and Owl templates.',
      'Validate merged views in automated tests via model.get_view(view_type="form").',
    ],
  },
  {
    id: 'testing-cicd',
    number: '09',
    pillar: 'pillar-3',
    pillarLabel: 'Pillar 3 · CS & Engineering',
    title: 'Automated Testing & CI/CD Discipline',
    subtitle: 'Write fast TransactionCase & HttpCase suites testing real non-admin ir.access permissions and multi-company isolation.',
    apps: ['base', 'sale', 'web'],
    readMinutes: 13,
    businessTrigger: {
      scenario:
        'All 40 unit tests passed in CI, yet sales reps hit AccessError five minutes after go-live because every single test ran as OdooBot (SUPERUSER_ID) and skipped testing Odoo 20 ir.access rules.',
      stakeholder: 'QA & Release Manager',
      constraint:
        'CI suite must verify real user roles (.with_user()), multi-company boundaries, and mocked external HTTP/JSON-2 integrations in under 30 seconds.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Testing as Real Non-Admin Users (.with_user)',
        functionalAction: 'Simulate a real Sales Representative and Warehouse Clerk executing the workflow.',
        functionalState: 'Catches missing ir.access operations (r/ru/cru/crud) and overly tight domain rules before deployment.',
        technicalMethod: 'self.env["sale.order"].with_user(self.sales_user)',
        technicalTables: ['ir_access', 'res_users', 'res_groups'],
        technicalSqlOrHook:
          'Never rely solely on self.env (which runs as OdooBot / superuser and completely bypasses ir.access checks).',
      },
      {
        stepNumber: 2,
        title: 'Multi-Company Isolation Assertions',
        functionalAction: 'Verify a user in Company A cannot read or link records owned by Company B.',
        functionalState: 'Prevents cross-company data leaks and check_company validation failures in production.',
        technicalMethod: '.with_user(user_a).with_company(company_a)',
        technicalTables: ['res_company', 'sale_order'],
        technicalSqlOrHook:
          'Assert with self.assertRaises(AccessError) when Company A user attempts to read Company B records.',
      },
      {
        stepNumber: 3,
        title: 'Mocking External APIs & Fast CI Runs',
        functionalAction: 'CI pipeline verifies shipping carrier / JSON-2 webhook integration without hitting live external servers.',
        functionalState: 'Deterministic, offline-safe tests that never flake or leak test orders to production carriers.',
        technicalMethod: 'unittest.mock.patch("requests.post") + @tagged("post_install", "-at_install")',
        technicalTables: [],
        technicalSqlOrHook:
          'Use setUpClass() for expensive shared fixtures (companies, users, products) so each test method runs in milliseconds.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'setup_class',
          label: 'setUpClass Fixtures',
          model: 'TransactionCase',
          table: 'In-Memory Savepoint',
          role: 'Creates non-admin users & companies once per class',
          keyFields: ['sales_user', 'company_a', 'company_b'],
        },
        {
          id: 'access_check',
          label: 'ir.access Role Enforcement',
          model: '.with_user(sales_user)',
          table: 'ir_access',
          role: 'Exercises real Odoo 20 operation codes & record domains',
          keyFields: ['operation (r/cru/crud)', 'domain'],
        },
        {
          id: 'http_case',
          label: 'HttpCase & Mocked I/O',
          model: 'HttpCase / unittest.mock',
          table: 'Browser / Mock',
          role: 'Verifies Owl tours & JSON-2 endpoints with mocked external APIs',
          keyFields: ['start_tour()', 'patch()'],
        },
      ],
      edges: [
        {
          from: 'setup_class',
          to: 'access_check',
          label: 'Drop Superuser Privileges',
          bridgeModule: 'odoo.tests.TransactionCase',
          hookMethod: 'model.with_user(non_admin).with_company(company_a)',
          explanation:
            'Switching away from SUPERUSER_ID forces Odoo 20 to evaluate unified ir.access rules on every create/read/write/unlink.',
        },
        {
          from: 'access_check',
          to: 'http_case',
          label: 'End-to-End CI Gate',
          bridgeModule: 'odoo.tests.HttpCase',
          hookMethod: 'odoo-bin --test-tags /my_module',
          explanation:
            'Runs targeted module tests quickly in CI and rolls back automatically on completion.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Superuser-Only Test with Live Network Call',
      naiveFile: 'tests/test_order_naive.py',
      naiveLanguage: 'python',
      naiveCode: `class TestOrderNaive(TransactionCase):
    def test_create_order(self):
        # Pitfall 1: Runs as OdooBot (SUPERUSER_ID) -> NEVER tests ir.access!
        order = self.env["sale.order"].create({"partner_id": 1})
        # Pitfall 2: Hardcoded ID 1 fails on fresh databases
        # Pitfall 3: Calls live external carrier API during CI!
        order.action_sync_carrier_api()
        self.assertTrue(order.id)`,
      naivePitfalls: [
        'Running as SUPERUSER_ID completely bypasses Odoo 20 ir.access rules, hiding production AccessErrors.',
        'Hardcoded database IDs (partner_id: 1) fail across different demo/clean databases.',
        'Real HTTP calls inside unit tests make CI slow, flaky, and dangerous.',
      ],
      engineeredTitle: 'Non-Admin ir.access + Multi-Company + Mocked API Test',
      engineeredFile: 'tests/test_order_ci.py',
      engineeredLanguage: 'python',
      engineeredCode: `from unittest.mock import patch
from odoo.exceptions import AccessError
from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestOrderSecurityAndSync(TransactionCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.company_a = cls.env["res.company"].create({"name": "Company A"})
        cls.company_b = cls.env["res.company"].create({"name": "Company B"})
        cls.sales_user = cls.env["res.users"].create({
            "name": "Alice Sales",
            "login": "alice_sales_test",
            "company_id": cls.company_a.id,
            "company_ids": [(6, 0, [cls.company_a.id])],
            "group_ids": [(6, 0, [cls.env.ref("sales_team.group_sale_salesman").id])],
        })
        cls.partner_b = cls.env["res.partner"].create({
            "name": "Company B Client",
            "company_id": cls.company_b.id,
        })

    def test_multi_company_isolation_and_mocked_sync(self):
        order_b = self.env["sale.order"].with_company(self.company_b).create({
            "partner_id": self.partner_b.id,
        })
        # 1. Verify Company A non-admin user is blocked by ir.access
        with self.assertRaises(AccessError):
            order_b.with_user(self.sales_user).read(["name"])

        # 2. Mock external HTTP API cleanly
        with patch("requests.post") as mock_post:
            mock_post.return_value.status_code = 200
            mock_post.return_value.json.return_value = {"tracking": "TRK-99"}
            order_b.action_sync_carrier_api()
            mock_post.assert_called_once()`,
      engineeredWins: [
        'Tests real non-admin ir.access enforcement using .with_user(self.sales_user).',
        'Verifies multi-company boundaries explicitly with assertRaises(AccessError).',
        'Uses setUpClass() and unittest.mock.patch() for sub-second, deterministic CI execution.',
      ],
    },
    sandbox: {
      prompt:
        'Why did a TransactionCase test pass in CI even though security/ir.access.csv had a typo in the model name?',
      options: [
        {
          id: 'opt-a',
          label: 'The test executed via self.env (OdooBot / SUPERUSER_ID), which bypasses ir.access checks',
          codePreview: 'self.env["my.model"].with_user(self.regular_user).create(vals)',
          isCorrect: true,
          feedback:
            'Correct. Always switch to a real non-admin user with .with_user() when testing access control.',
        },
        {
          id: 'opt-b',
          label: 'TransactionCase disables all Python exceptions by default',
          codePreview: '# Exceptions disabled',
          isCorrect: false,
          feedback:
            'Incorrect. TransactionCase raises exceptions normally—it simply defaults to SUPERUSER_ID in self.env.',
        },
        {
          id: 'opt-c',
          label: 'ir.access.csv is only evaluated in HttpCase, never in TransactionCase',
          codePreview: '# Only HttpCase checks ir.access',
          isCorrect: false,
          feedback:
            'Incorrect. TransactionCase fully enforces ir.access whenever you execute operations via .with_user(non_admin_user).',
        },
      ],
      verificationTitle: 'CI Test Runner Invocation',
      verificationFile: '.github/workflows/odoo20-ci.yml',
      verificationLanguage: 'bash',
      verificationCode: `# Run only your custom module tests with strict SQL/warning output
odoo-bin \\
  -d ci_test_db \\
  -i custom_sale_security \\
  --test-tags /custom_sale_security \\
  --without-demo=all \\
  --stop-after-init`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -i custom_sale_security --test-tags /custom_sale_security --stop-after-init',
      companionPath: 'odoo20-atlas-companion/pillar3/custom_sale_security',
    },
    prChallenge: {
      title: 'TransactionCase Security Test Review',
      scenario: 'A developer wrote this test for unified ir.access permissions. Click the lines that give a false sense of security.',
      lines: [
        { lineNumber: 1, code: 'def test_note_access(self):', kind: 'context' },
        {
          lineNumber: 2,
          code: '    note = self.env["handbook.note"].create({"name": "Test"})',
          kind: 'add',
          bug: {
            title: 'Testing Only as Superuser (OdooBot)',
            impact: 'self.env runs as SUPERUSER_ID in TransactionCase, bypassing every ir.access rule!',
            fix: 'Always call .with_user(non_admin_user) when testing create/read/write/unlink permissions.',
          },
        },
        {
          lineNumber: 3,
          code: '    self.assertEqual(note.partner_id.id, 1)',
          kind: 'add',
          bug: {
            title: 'Hardcoded Database ID (1)',
            impact: 'Database IDs vary across clean vs. demo databases and break CI.',
            fix: 'Reference records created in setUpClass() or self.env.ref(...).',
          },
        },
      ],
    },
    keyTakeaways: [
      'Always test business flows with .with_user(non_admin_user), never solely as OdooBot.',
      'Create shared fixtures in setUpClass() to keep test suites fast enough to run on every pull request.',
      'Mock all external HTTP/JSON-2 endpoints and assert multi-company isolation explicitly.',
    ],
  },
];
