import { Lesson } from '../types/curriculum';

export const OCA_LESSONS: Lesson[] = [
  {
    id: 'oca-queue-job-async',
    number: '19',
    pillar: 'production',
    pillarLabel: 'Production Essentials',
    title: 'Async ERP Jobs & DAGs with OCA queue_job (Odoo 20)',
    subtitle:
      'Offload heavy invoice posting, EDI syncs, and bulk stock updates out of the HTTP worker using OCA/queue 20.0 (with_delay, delayable DAGs, ir.access, and trap_jobs).',
    apps: ['queue_job', 'base', 'mail'],
    readMinutes: 13,
    ocaReferences: [
      {
        label: 'OCA/queue · queue_job (20.0)',
        repo: 'OCA/queue',
        url: 'https://github.com/OCA/queue/tree/20.0/queue_job',
        license: 'LGPL-3',
      },
      {
        label: 'OCA/queue · test_queue_job (20.0)',
        repo: 'OCA/queue',
        url: 'https://github.com/OCA/queue/tree/20.0/test_queue_job',
        license: 'LGPL-3',
      },
    ],
    businessTrigger: {
      scenario:
        'When a B2B customer confirms a 400-line Sales Order, calling external carrier rating APIs and generating fulfillment webhooks inline blocks the HTTP worker past 60s and rolls back the entire SO confirmation on a single network hiccup.',
      stakeholder: 'Backend Systems Architect',
      constraint:
        'Must run strictly on Odoo 20.0 CE (queue_job 20.0.1.0.0), persist jobs in the same PostgreSQL transaction until commit, deduplicate retries with identity_exact, and test deterministically via trap_jobs().',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Enqueue in Same Transaction via with_delay()',
        functionalAction: 'Operations confirms the Sales Order; the UI returns immediately with a queued background task.',
        functionalState: 'A queue.job record is created in state "pending" inside queue.job, governed by Odoo 20 unified ir.access multi-company rules.',
        technicalMethod: 'models.AbstractModel.with_delay() / delayable() (OCA/queue queue_job/models/base.py)',
        technicalTables: ['queue_job', 'queue_job_channel', 'queue_job_function', 'ir_access'],
        technicalSqlOrHook:
          'with_delay(priority=..., eta=..., max_retries=..., channel=..., identity_key=identity_exact) stores serialized recordset, args, and _job_edit_sentinel=EDIT_SENTINEL.',
      },
      {
        stepNumber: 2,
        title: 'Compose Sequential & Parallel DAGs (chain / group)',
        functionalAction: 'Reserve warehouse stock first, fan out parcel labels concurrently, then email the dispatch ASN.',
        functionalState: 'Downstream jobs stay in state "wait_dependencies" until every upstream parent completes "done".',
        technicalMethod: 'chain() & group() on DelayableGraph (OCA/queue queue_job/delay.py)',
        technicalTables: ['queue_job'],
        technicalSqlOrHook:
          'chain(pick.delayable().action_assign(), group(...)).delay() attaches parent/child graph edges via graph_uuid; .delay() MUST be invoked on the root graph.',
      },
      {
        stepNumber: 3,
        title: 'Handle Transient Errors & Test Deterministically',
        functionalAction: 'A rate-limited 3PL endpoint returns HTTP 429; Odoo automatically backs off and retries without crashing the order.',
        functionalState: 'Job returns to "enqueued" on RetryableJobError instead of failing permanently, and unit tests verify dispatch without live workers.',
        technicalMethod: 'RetryableJobError(..., seconds=60) + trap_jobs() (test_queue_job)',
        technicalTables: ['queue_job'],
        technicalSqlOrHook:
          'Inside TransactionCase, "with trap_jobs() as trap:" intercepts Job creation so trap.assert_jobs_count() and trap.perform_enqueued_jobs() validate logic in milliseconds.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'caller',
          label: 'Odoo Model Action',
          model: 'sale.order / stock.picking',
          table: 'sale_order',
          role: 'Calls .with_delay() or .delayable() inside TX',
          keyFields: ['company_id', 'state'],
        },
        {
          id: 'queue_job',
          label: 'Job Queue Store',
          model: 'queue.job',
          table: 'queue_job',
          role: 'Holds pending, wait_dependencies, started, done, failed states',
          keyFields: ['uuid', 'graph_uuid', 'state', 'channel_method_name', 'identity_key'],
        },
        {
          id: 'channel_cfg',
          label: 'Channel & Function',
          model: 'queue.job.channel / function',
          table: 'queue_job_channel',
          role: 'Controls worker concurrency limits & retry patterns',
          keyFields: ['name', 'parent_id', 'capacity'],
        },
        {
          id: 'jobrunner',
          label: 'JobRunner Worker',
          model: 'queue_job/jobrunner',
          table: 'queue_job',
          role: 'Executes HTTP runjob endpoint after COMMIT with isolated cursor',
          keyFields: ['date_started', 'date_done', 'exc_info'],
        },
      ],
      edges: [
        {
          from: 'caller',
          to: 'queue_job',
          label: '1. Enqueue on TX Commit',
          bridgeModule: 'queue_job (OCA 20.0)',
          hookMethod: 'with_delay(identity_key=identity_exact).sync_carrier()',
          explanation: 'If the main transaction rolls back, PostgreSQL rolls back the queue.job insert too—zero phantom jobs.',
        },
        {
          from: 'queue_job',
          to: 'channel_cfg',
          label: '2. Route by Channel',
          bridgeModule: 'queue_job (OCA 20.0)',
          hookMethod: 'queue.job.channel capacity matching',
          explanation: 'Rate-limited external APIs map to dedicated sub-channels (e.g. root.edi with capacity=2) to protect DB workers.',
        },
        {
          from: 'channel_cfg',
          to: 'jobrunner',
          label: '3. Retry / DAG Release',
          bridgeModule: 'queue_job (OCA 20.0)',
          hookMethod: 'RetryableJobError / DelayableChain.on_done()',
          explanation: 'Transient HTTP 429/503 raises RetryableJobError; clean completion unlocks dependent graph children.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Naive Blocking Call in HTTP Request Thread',
      naiveFile: 'models/sale_order_naive.py',
      naiveLanguage: 'python',
      naiveCode: `import requests
from odoo import models

class SaleOrder(models.Model):
    _inherit = "sale.order"

    def action_confirm(self):
        res = super().action_confirm()
        for order in self:
            # BUG 1: Blocks browser HTTP worker on network I/O
            # BUG 2: A transient timeout aborts the whole confirmation TX
            # BUG 3: Zero deduplication if triggered concurrently
            requests.post(
                "https://edi.example.com/orders",
                json={"name": order.name, "amount": order.amount_total},
                timeout=30,
            ).raise_for_status()
        return res`,
      naivePitfalls: [
        'Holds PostgreSQL row locks on sale.order and stock.quant while waiting on external HTTP sockets.',
        'Transient third-party outage forces a full ERP rollback after business validation already succeeded.',
        'Impossible to throttle concurrency per external endpoint when 200 orders confirm simultaneously.',
      ],
      engineeredTitle: 'OCA queue_job 20.0 Pattern (Chain + Identity Key + RetryableJobError)',
      engineeredFile: 'models/sale_order_async.py',
      engineeredLanguage: 'python',
      engineeredCode: `import requests
from odoo import models
from odoo.addons.queue_job.delay import chain
from odoo.addons.queue_job.exception import RetryableJobError
from odoo.addons.queue_job.job import identity_exact

class SaleOrder(models.Model):
    _inherit = "sale.order"

    def action_confirm(self):
        res = super().action_confirm()
        for order in self:
            # Enqueue per-order DAG after DB commit; deduplicated by identity_exact
            workflow = chain(
                order.delayable(
                    channel="root.edi",
                    identity_key=identity_exact,
                    description=order.env._("Push SO %s to EDI", order.name),
                )._job_push_edi_payload(),
                order.delayable(channel="root.edi")._job_mark_edi_synced(),
            )
            workflow.delay()
        return res

    def _job_push_edi_payload(self):
        self.ensure_one()
        try:
            resp = requests.post(
                "https://edi.example.com/orders",
                json={"id": self.id, "name": self.name},
                timeout=10,
            )
            resp.raise_for_status()
        except requests.Timeout as exc:
            # Backoff 120s without counting against permanent failure if transient
            raise RetryableJobError(
                self.env._("EDI endpoint timed out for %s", self.name),
                seconds=120,
            ) from exc`,
      engineeredWins: [
        'Transactionally safe: jobs only become visible to workers once the SO confirmation COMMIT succeeds.',
        'Uses chain() + delay() on the root graph object and identity_exact to drop duplicate pending jobs.',
        'Dedicated channel="root.edi" throttles concurrency without starving interactive ERP HTTP workers.',
      ],
    },
    sandbox: {
      prompt:
        'In OCA queue_job for Odoo 20.0, how should a TransactionCase verify that a method enqueued a delayed job without booting an external jobrunner worker?',
      options: [
        {
          id: 'sleep',
          label: 'Call cr.commit() + time.sleep(5) inside test',
          codePreview: 'self.env.cr.commit()\ntime.sleep(5)',
          isCorrect: false,
          feedback:
            'Never call cr.commit() inside TransactionCase—it breaks test rollback isolation and flakes under CI load.',
        },
        {
          id: 'trap',
          label: 'Wrap test in trap_jobs() context manager',
          codePreview: 'with trap_jobs() as trap:\n    order.action_confirm()\n    trap.assert_jobs_count(2)',
          isCorrect: true,
          feedback:
            'Correct. trap_jobs() mocks Job creation inside your test transaction so trap.assert_enqueued_job(...) and trap.perform_enqueued_jobs() run fast and deterministically.',
        },
        {
          id: 'sudo_unlink',
          label: 'Manually search & mark queue.job rows done',
          codePreview: 'self.env["queue.job"].sudo().search([]).write({"state": "done"})',
          isCorrect: false,
          feedback:
            'Bypassing EDIT_SENTINEL and mocking state manually does not test the serialized args/kwargs or execute the job body.',
        },
      ],
      verificationTitle: 'Verified Test Pattern · OCA test_queue_job (Odoo 20.0)',
      verificationFile: 'tests/test_sale_edi_queue.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests.common import TransactionCase
from odoo.addons.queue_job.job import identity_exact
from odoo.addons.queue_job.tests.common import trap_jobs

class TestSaleEdiQueue(TransactionCase):
    def test_confirm_enqueues_edi_chain(self):
        order = self.env["sale.order"].create({"partner_id": self.env.ref("base.res_partner_1").id})
        with trap_jobs() as trap:
            order.action_confirm()
            trap.assert_jobs_count(2)
            trap.assert_enqueued_job(
                order._job_push_edi_payload,
                properties={"channel": "root.edi", "identity_key": identity_exact},
            )`,
      odooBinCommand:
        'odoo-bin -d odoo20_db -i queue_job,test_queue_job --test-enable --stop-after-init',
      companionPath: 'OCA/queue/tree/20.0/queue_job',
    },
    prChallenge: {
      title: 'Spot the Bug: OCA queue_job PR Review (Odoo 20.0)',
      scenario:
        'A developer added an async supplier sync job using OCA queue_job 20.0, but jobs either fail to wait on dependencies or hit protected field guards.',
      lines: [
        { lineNumber: 1, code: 'def action_sync_bundle(self):', kind: 'context' },
        { lineNumber: 2, code: '    step1 = self.delayable()._fetch_supplier_prices()', kind: 'add' },
        {
          lineNumber: 3,
          code: '    step2 = self.delayable()._recompute_margins().delay()',
          kind: 'add',
          bug: {
            title: 'Delayable Graph Root Violation',
            impact: 'Calling .delay() on a child Delayable inside chain() breaks graph dependency linking.',
            fix: 'Remove .delay() on step2 and call .delay() only once on the outer chain(step1, step2).',
          },
        },
        {
          lineNumber: 4,
          code: '    chain(step1, step2)',
          kind: 'add',
          bug: {
            title: 'Missing Root .delay() Execution',
            impact: 'Constructs a DelayableChain object in memory without ever creating queue.job records in PostgreSQL.',
            fix: 'Invoke chain(step1, step2).delay() at the end.',
          },
        },
        { lineNumber: 5, code: 'def _fetch_supplier_prices(self):', kind: 'context' },
        { lineNumber: 6, code: '    self.ensure_one()', kind: 'context' },
        {
          lineNumber: 7,
          code: '    self.env["queue.job"].browse(self.env.context["job_uuid"]).write({"name": "Done"})',
          kind: 'add',
          bug: {
            title: 'Protected Field Write + UUID vs Integer ID Mismatch',
            impact: '"name" is listed in QueueJob._protected_fields guarded by EDIT_SENTINEL, and job_uuid is a string UUID, not a DB row integer ID.',
            fix: 'Pass description= at delayable() enqueue time instead of mutating protected queue.job fields.',
          },
        },
      ],
    },
    keyTakeaways: [
      'Use OCA/queue queue_job (branch 20.0) when external I/O, heavy batch recomputations, or rate-limited webhooks should run after PostgreSQL COMMIT.',
      'Combine channel concurrency limits, identity_exact deduplication, and RetryableJobError so transient failures back off cleanly without rolling back core ERP state.',
      'Reference source: https://github.com/OCA/queue/tree/20.0/queue_job (LGPL-3, tested via trap_jobs()).',
    ],
  },
  {
    id: 'oca-o2c-bridge-valuation-hooks',
    number: '20',
    pillar: 'pillar-3',
    pillarLabel: 'Pillar 3 · Cross-Module Bridge & Extensions',
    title: 'OCA O2C Bridge, Picking Splits & FIFO Hooks (Odoo 20)',
    subtitle:
      'Study how OCA/stock-logistics-workflow 20.0 links deliveries to invoices, prevents editing invoiced stock moves, splits pickings safely, and hooks Odoo 20 FIFO move valuation.',
    apps: ['sale_stock_picking_invoice_link', 'stock_picking_invoice_link', 'stock_account_product_run_fifo_hook', 'stock_split_picking'],
    readMinutes: 14,
    ocaReferences: [
      {
        label: 'OCA · sale_stock_picking_invoice_link (20.0)',
        repo: 'OCA/stock-logistics-workflow',
        url: 'https://github.com/OCA/stock-logistics-workflow/tree/20.0/sale_stock_picking_invoice_link',
        license: 'AGPL-3',
      },
      {
        label: 'OCA · stock_picking_invoice_link (20.0)',
        repo: 'OCA/stock-logistics-workflow',
        url: 'https://github.com/OCA/stock-logistics-workflow/tree/20.0/stock_picking_invoice_link',
        license: 'AGPL-3',
      },
      {
        label: 'OCA · stock_account_product_run_fifo_hook (20.0)',
        repo: 'OCA/stock-logistics-workflow',
        url: 'https://github.com/OCA/stock-logistics-workflow/tree/20.0/stock_account_product_run_fifo_hook',
        license: 'LGPL-3',
      },
      {
        label: 'OCA · stock_split_picking (20.0)',
        repo: 'OCA/stock-logistics-workflow',
        url: 'https://github.com/OCA/stock-logistics-workflow/tree/20.0/stock_split_picking',
        license: 'AGPL-3',
      },
    ],
    businessTrigger: {
      scenario:
        'A distribution company invoices partial deliveries separately and splits urgent backorder pickings before validation, while finance needs custom cost hooks inside Odoo 20 move-level FIFO without breaking multi-DB deployments.',
      stakeholder: 'Supply Chain & Financial Architect',
      constraint:
        'Must use Odoo 20.0 CE valuation (no removed stock.valuation.layer), block qty edits on already-invoiced done moves, and guard process-wide post_load monkey-patches per database.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Trace Picking <-> Invoice Lines via O2C Bridge Hook',
        functionalAction: 'Accountant creates an invoice from a partially delivered Sales Order and jumps straight to the linked Delivery Orders.',
        functionalState: 'Invoices display exact related Pickings, and Warehouse staff cannot silently alter product_uom_qty on an already-invoiced done move.',
        technicalMethod: 'SaleOrderLine._prepare_invoice_line() + StockMove.invoice_line_ids (sale_stock_picking_invoice_link 20.0)',
        technicalTables: ['stock_move_invoice_line_rel', 'stock_move', 'account_move_line', 'stock_picking'],
        technicalSqlOrHook:
          'sale_stock_picking_invoice_link populates vals["move_line_ids"] = [Command.set(stock_moves.ids)] using move.quantity and move.location_dest_usage != "inventory".',
      },
      {
        stepNumber: 2,
        title: 'Split Unvalidated Pickings Cleanly Before Done',
        functionalAction: 'Warehouse Lead moves 3 urgent lines from WH/OUT/0042 into a new wave picking before validation.',
        functionalState: 'Original picking preserves history and chatter backlinks; newly created picking gets only the split moves re-confirmed.',
        technicalMethod: 'StockPicking._create_split_order() & _split_off_moves() (stock_split_picking 20.0)',
        technicalTables: ['stock_picking', 'stock_move', 'stock_move_line', 'mail_message'],
        technicalSqlOrHook:
          'Rejects done/cancel pickings, clones shell header via copy({"name": "/", "move_ids": [], "move_line_ids": []}), reassigns moves & move_line_ids, then calls _action_confirm(merge=False).',
      },
      {
        stepNumber: 3,
        title: 'Guard Process-Wide post_load FIFO Hooks Across DBs',
        functionalAction: 'Finance injects custom landed-cost adjustments during Odoo 20 FIFO stack consumption on outgoing deliveries.',
        functionalState: 'Custom FIFO candidate logic runs on Odoo 20 stock.move valuation without breaking other databases hosted in the same Odoo process.',
        technicalMethod: 'post_load_hook() + hasattr(self, "_run_fifo_prepare_candidate_update") (stock_account_product_run_fifo_hook 20.0)',
        technicalTables: ['stock_move', 'product_product', 'stock_lot'],
        technicalSqlOrHook:
          'Odoo 20 values FIFO directly on stock.move (no stock.valuation.layer). When monkey-patching via post_load, OCA checks hasattr(self, hook_method) before diverging from _get_fifo_value_original().',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'sol',
          label: 'SO Line Bridge',
          model: 'sale.order.line',
          table: 'sale_order_line',
          role: 'Collects done, uninvoiced stock.move rows via get_stock_moves_link_invoice()',
          keyFields: ['qty_to_invoice', 'move_ids'],
        },
        {
          id: 'aml',
          label: 'Invoice Line Link',
          model: 'account.move.line',
          table: 'stock_move_invoice_line_rel',
          role: 'M2M relation linking invoice lines to stock.move + computed account.move.picking_ids',
          keyFields: ['move_line_ids', 'invoice_ids', 'picking_ids'],
        },
        {
          id: 'split_pick',
          label: 'Picking Split',
          model: 'stock.picking',
          table: 'stock_picking',
          role: '_split_off_moves() clones header without moves and reconfirms non-draft transfers',
          keyFields: ['state', 'move_ids', 'move_line_ids'],
        },
        {
          id: 'fifo_hook',
          label: 'Odoo 20 FIFO Hook',
          model: 'product.product / stock.move',
          table: 'stock_move',
          role: 'Replaces raw stock.valuation.layer hacks with _run_fifo_prepare_candidate_update()',
          keyFields: ['value', 'lot_id', 'is_in', 'is_out'],
        },
      ],
      edges: [
        {
          from: 'sol',
          to: 'aml',
          label: '1. Link Done Moves',
          bridgeModule: 'sale_stock_picking_invoice_link (20.0)',
          hookMethod: '_prepare_invoice_line() -> Command.set(stock_moves.ids)',
          explanation: 'Reuses Odoo Command.set instead of direct SQL on M2M table; supports negative qty_to_invoice via filtered("to_refund").',
        },
        {
          from: 'aml',
          to: 'split_pick',
          label: '2. Lock Invoiced Qty',
          bridgeModule: 'stock_picking_invoice_link & stock_split_picking (20.0)',
          hookMethod: 'StockMove.write() vs _split_off_moves()',
          explanation: 'Done moves linked to invoices reject product_uom_qty edits; unvalidated pickings can safely split open moves via _create_split_order().',
        },
        {
          from: 'split_pick',
          to: 'fifo_hook',
          label: '3. Valuate Outgoing Moves',
          bridgeModule: 'stock_account_product_run_fifo_hook (20.0)',
          hookMethod: '_get_fifo_value() / _correct_inventory_valuation(from_date)',
          explanation: 'Operates directly on Odoo 20 stock.move.value & lot_valuated stacks, isolating multi-DB instances via hasattr().',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Naive Legacy Layer Assumption & Un-guarded Monkey Patch',
      naiveFile: 'hooks_naive.py',
      naiveLanguage: 'python',
      naiveCode: `from odoo.addons.stock_account.models.product import ProductProduct

# BUG 1: Assumes removed stock.valuation.layer model exists in Odoo 20
# BUG 2: Process-wide post_load patch breaks other DBs without this module
def _custom_fifo_value(self, quantity, lot=None, stack_size_extra_qty=0):
    layers = self.env["stock.valuation.layer"].search([("product_id", "=", self.id)])
    custom_val = self._compute_custom_layer_cost(layers)
    return custom_val

def post_load_hook():
    ProductProduct._get_fifo_value = _custom_fifo_value`,
      naivePitfalls: [
        'Crashes immediately with KeyError: "stock.valuation.layer" on Odoo 20.0 CE.',
        'Mutates ProductProduct globally across every database in the Odoo server without falling back when the addon is not installed.',
        'Never saves _get_fifo_value_original, breaking fallback behavior.',
      ],
      engineeredTitle: 'OCA 20.0 post_load Pattern & Safe Bridge Write Guard',
      engineeredFile: 'models/fifo_and_link_patterns.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import Command, models
from odoo.addons.stock_account.models.product import ProductProduct

def _patched_fifo_value(self, quantity, lot=None, stack_size_extra_qty=0):
    self.ensure_one()
    # Multi-DB safety guard from OCA stock_account_product_run_fifo_hook 20.0:
    if not hasattr(self, "_run_fifo_prepare_candidate_update"):
        return self._get_fifo_value_original(
            quantity, lot=lot, stack_size_extra_qty=stack_size_extra_qty
        )
    return self._get_fifo_value_original(
        quantity, lot=lot, stack_size_extra_qty=stack_size_extra_qty
    )

class SaleOrderLineBridge(models.Model):
    _inherit = "sale.order.line"

    def _prepare_invoice_line(self, **optional_values):
        vals = super()._prepare_invoice_line(**optional_values)
        done_moves = self.move_ids.filtered(
            lambda m: m.state == "done" and m.location_dest_usage != "inventory"
        )
        # Declarative Command.set() links invoice line to exact fulfilled moves
        vals["move_line_ids"] = [Command.set(done_moves.ids)]
        return vals`,
      engineeredWins: [
        'Multi-database safe: hasattr(self, hook_method) cleanly bypasses uninstalled databases in post_load.',
        'Uses Odoo 20 stock.move fields (location_dest_usage, move.value) instead of removed stock.valuation.layer.',
        'Demonstrates clean bridge inheritance via super()._prepare_invoice_line() + Command.set().',
      ],
    },
    sandbox: {
      prompt:
        'Why does OCA stock_account_product_run_fifo_hook (20.0) check hasattr(self, "_run_fifo_prepare_candidate_update") inside its monkey-patched _get_fifo_value_new()?',
      options: [
        {
          id: 'multi_db',
          label: 'Because post_load patches the Python class process-wide across all DBs',
          codePreview: 'if not hasattr(self, "_run_fifo_prepare_candidate_update"):\n    return self._get_fifo_value_original(...)',
          isCorrect: true,
          feedback:
            'Exact. Model class methods live in shared Python memory per worker process; hasattr() guarantees DBs without the module cleanly fall back to _get_fifo_value_original.',
        },
        {
          id: 'async_lock',
          label: 'Because Odoo 20 removed hasattr from ORM models inside workers',
          codePreview: 'return super()._get_fifo_value(quantity)',
          isCorrect: false,
          feedback: 'hasattr() is standard Python and used specifically to inspect the DB-scoped model registry class.',
        },
        {
          id: 'svl_compat',
          label: 'To toggle between stock.valuation.layer and stock.move',
          codePreview: 'self.env["stock.valuation.layer"]',
          isCorrect: false,
          feedback: 'stock.valuation.layer does not exist in Odoo 20.0; the check is strictly for multi-DB isolation.',
        },
      ],
      verificationTitle: 'Verified Hook Test Pattern · OCA stock-logistics-workflow (Odoo 20.0)',
      verificationFile: 'tests/test_fifo_and_link_hooks.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests.common import TransactionCase
from odoo.exceptions import UserError

class TestOcaWorkflowHooks(TransactionCase):
    def test_invoiced_done_move_blocks_qty_edit(self):
        # Verified pattern from OCA stock_picking_invoice_link 20.0:
        # Once stock.move is done and linked via invoice_line_ids, writing product_uom_qty raises UserError
        move = self.env["stock.move"].create({...})
        with self.assertRaises(UserError):
            move.write({"product_uom_qty": 99.0})`,
      odooBinCommand:
        'odoo-bin -d odoo20_db -i sale_stock_picking_invoice_link,stock_account_product_run_fifo_hook --test-enable --stop-after-init',
      companionPath: 'OCA/stock-logistics-workflow/tree/20.0/stock_account_product_run_fifo_hook',
    },
    prChallenge: {
      title: 'Spot the Bug: O2C Picking Split & Invoice Link PR Review (Odoo 20.0)',
      scenario:
        'A developer copied part of a picking-split & move-link customization for Odoo 20.0 without respecting state guards, ORM write hooks, or Odoo 20 valuation.',
      lines: [
        { lineNumber: 1, code: 'def action_custom_split_picking(self, moves):', kind: 'context' },
        {
          lineNumber: 2,
          code: '    new_pick = self.copy({"move_ids": [(6, 0, moves.ids)]})',
          kind: 'add',
          bug: {
            title: 'Missing State Guard & Duplicate Copy Semantics',
            impact: 'Done/cancel pickings must reject splitting, and passing move_ids in copy() re-links/duplicates inconsistently instead of cloning an empty shell.',
            fix: 'Check state not in ("done", "cancel"), copy empty header ({"name": "/", "move_ids": [], "move_line_ids": []}), then moves.write({"picking_id": new_pick.id}).',
          },
        },
        {
          lineNumber: 3,
          code: '    for mv in moves: self.env.cr.execute("UPDATE stock_move SET product_uom_qty = 1 WHERE id=%s", (mv.id,))',
          kind: 'add',
          bug: {
            title: 'Raw SQL Bypasses Invoiced-Move Protection',
            impact: 'Skips StockMove.write() validation in stock_picking_invoice_link, silently corrupting invoiced quantities and staling ORM caches.',
            fix: 'Always update via ORM mv.write(...) so invoiced-move UserError protection and recomputations fire.',
          },
        },
        {
          lineNumber: 4,
          code: '    layers = self.env["stock.valuation.layer"].search([("stock_move_id", "in", moves.ids)])',
          kind: 'add',
          bug: {
            title: 'Removed Odoo 20 Valuation Model',
            impact: 'stock.valuation.layer was removed in Odoo 20.0 CE; valuation now lives on stock.move (value) and product.value.',
            fix: 'Read moves.mapped("value") or hook ProductProduct._run_fifo_prepare_candidate_update().',
          },
        },
      ],
    },
    keyTakeaways: [
      'OCA/stock-logistics-workflow (branch 20.0) provides battle-tested blueprints for O2C invoice linking, picking splits, and Odoo 20 move-level FIFO hooks.',
      'Whenever you must use a process-wide post_load hook in Odoo 20, guard every entry point with hasattr(self, hook_method) so non-installed databases fall back safely.',
      'Reference repos: https://github.com/OCA/stock-logistics-workflow/tree/20.0 (AGPL-3 / LGPL-3).',
    ],
  },
];
