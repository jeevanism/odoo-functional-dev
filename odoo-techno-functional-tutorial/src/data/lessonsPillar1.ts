import { Lesson } from '../types/curriculum';

export const PILLAR_1_LESSONS: Lesson[] = [
  {
    id: 'o2c-backbone',
    number: '01',
    pillar: 'pillar-1',
    pillarLabel: 'Pillar 1 · Core Architecture',
    title: 'The Order-to-Cash Backbone',
    subtitle: 'Trace sale.order through stock.picking to account.move via bridge hooks without circular dependencies.',
    apps: ['sale', 'sale_stock', 'stock', 'account'],
    readMinutes: 14,
    prChallenge: {
      title: 'Sales-to-Invoice Custom Hook',
      scenario: 'A developer submitted this PR to copy a warehouse flag onto customer invoices. Click the buggy lines.',
      lines: [
        { lineNumber: 1, code: 'def _prepare_invoice(self):', kind: 'add' },
        { lineNumber: 2, code: '    vals = super()._prepare_invoice()', kind: 'add' },
        {
          lineNumber: 3,
          code: '    for line in self.order_line:',
          kind: 'add',
        },
        {
          lineNumber: 4,
          code: '        prod = self.env["product.product"].browse(line.product_id.id)',
          kind: 'add',
          bug: {
            title: 'Prefetch Cache Broken Inside Loop (N+1 Trap)',
            impact: 'Calling browse(line.product_id.id) inside a loop breaks ORM batch prefetching, firing extra SELECT queries per order line.',
            fix: 'Access line.product_id directly (already prefetched) or read fields outside the loop.',
          },
        },
        { lineNumber: 5, code: '        if prod.x_is_hazmat:', kind: 'add' },
        { lineNumber: 6, code: '            vals["narration"] = "HAZMAT SHIPMENT"', kind: 'add' },
        {
          lineNumber: 7,
          code: '    self.env.cr.commit()',
          kind: 'add',
          bug: {
            title: 'Forbidden cr.commit() Breaks Transaction Atomicity',
            impact: 'Committing inside _prepare_invoice() breaks Odoo request transactions and TransactionCase rollback isolation.',
            fix: 'Remove cr.commit(); let Odoo manage the transaction boundary.',
          },
        },
        { lineNumber: 8, code: '    return vals', kind: 'add' },
      ],
    },
    businessTrigger: {
      scenario:
        'A client asks to block Delivery Order validation if the linked Sales Order requires a 30% upfront deposit and its down-payment invoice is not yet paid—while propagating a custom "Contract Reference" field cleanly onto both the Delivery Slip and Customer Invoice.',
      stakeholder: 'Operations Director & Finance Controller',
      constraint:
        'Must not create circular dependencies between sale, stock, and account; must support partial deliveries and multi-order batch validation.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Quotation Confirmed into Sales Order',
        functionalAction: 'Salesperson clicks Confirm on a Quotation in the Sales app.',
        functionalState: 'Quotation moves from draft to sale; Delivery smart button appears with count 1.',
        technicalMethod: 'sale.order.action_confirm() -> sale.order.line._action_launch_stock_rule()',
        technicalTables: ['sale_order', 'stock_picking', 'stock_move', 'procurement_group'],
        technicalSqlOrHook:
          'sale_stock injects _action_launch_stock_rule() and calls _prepare_procurement_values() to pass custom metadata into stock.rule.run().',
      },
      {
        stepNumber: 2,
        title: 'Warehouse Validates Delivery Order',
        functionalAction: 'Warehouse clerk sets done quantities and clicks Validate on the Delivery Order.',
        functionalState: 'Stock moves transition to done; on-hand inventory decreases; qty_delivered updates on SO lines.',
        technicalMethod: 'stock.picking.button_validate() -> stock.move._action_done()',
        technicalTables: ['stock_picking', 'stock_move', 'stock_move_line', 'stock_quant'],
        technicalSqlOrHook:
          'Override button_validate() in your bridge module to inspect picking.sale_id.invoice_ids before calling super().button_validate().',
      },
      {
        stepNumber: 3,
        title: 'Customer Invoice Created & Posted',
        functionalAction: 'Billing specialist clicks Create Invoice on the Sales Order and confirms the draft invoice.',
        functionalState: 'Draft customer invoice posts as out_invoice; receivable journal items are generated.',
        technicalMethod: 'sale.order._create_invoices() -> _prepare_invoice() / line._prepare_invoice_line()',
        technicalTables: ['account_move', 'account_move_line', 'sale_order_line_invoice_rel'],
        technicalSqlOrHook:
          'Extend _prepare_invoice() and return {**super()._prepare_invoice(), "x_contract_ref": self.x_contract_ref}.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'sale_order',
          label: 'Sales Order',
          model: 'sale.order / sale.order.line',
          table: 'sale_order',
          role: 'Commercial commitment & pricing source of truth',
          keyFields: ['state', 'order_line', 'picking_ids', 'invoice_ids', 'x_contract_ref'],
        },
        {
          id: 'stock_picking',
          label: 'Delivery Order',
          model: 'stock.picking / stock.move',
          table: 'stock_picking',
          role: 'Physical fulfillment & reservation ledger',
          keyFields: ['state', 'sale_id', 'move_ids', 'move_line_ids', 'origin'],
        },
        {
          id: 'account_move',
          label: 'Customer Invoice',
          model: 'account.move / account.move.line',
          table: 'account_move',
          role: 'Legal accounting entry & receivable balance',
          keyFields: ['move_type', 'state', 'payment_state', 'invoice_line_ids', 'invoice_origin'],
        },
      ],
      edges: [
        {
          from: 'sale_order',
          to: 'stock_picking',
          label: 'Procurement Launch',
          bridgeModule: 'sale_stock',
          hookMethod: '_prepare_procurement_values() & _action_launch_stock_rule()',
          explanation:
            'sale_stock bridges sale and stock without either core module depending on the other. Values returned by _prepare_procurement_values() flow into stock.rule._get_stock_move_values().',
        },
        {
          from: 'sale_order',
          to: 'account_move',
          label: 'Invoice Generation',
          bridgeModule: 'sale',
          hookMethod: '_prepare_invoice() & _prepare_invoice_line()',
          explanation:
            'Keeps field propagation declarative. Overriding _prepare_invoice() ensures both direct invoices and wizard-generated down payments receive your custom header fields.',
        },
        {
          from: 'stock_picking',
          to: 'account_move',
          label: 'Delivered Qty & Deposit Check',
          bridgeModule: 'custom_sale_stock_deposit',
          hookMethod: 'stock.picking.button_validate()',
          explanation:
            'At delivery validation, check picking.sale_id.invoice_ids payment_state ("paid" or "in_payment" -> v20 "paid"/"reconciled") before allowing stock to leave.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Fragile Junior Override',
      naiveFile: 'models/stock_picking_naive.py',
      naiveLanguage: 'python',
      naiveCode: `class StockPicking(models.Model):
    _inherit = "stock.picking"

    def button_validate(self):
        # Pitfall 1: Assumes single record (crashes on batch validate!)
        # Pitfall 2: Searches by string 'origin' instead of FK sale_id
        so = self.env["sale.order"].search([("name", "=", self.origin)], limit=1)
        if so:
            # Pitfall 3: N+1 query inside loop + legacy status check
            for inv in so.invoice_ids:
                if inv.payment_state != "paid":
                    raise UserError("Invoice not paid!")
            # Pitfall 4: Mutates invoice directly during stock validation
            so.invoice_ids.write({"ref": so.x_contract_ref})
        return super().button_validate()`,
      naivePitfalls: [
        'Breaks with ValueError: Expected singleton whenever a warehouse user validates multiple pickings at once.',
        'String matching on self.origin fails for split backorders or renamed sequences.',
        'Fails to check Odoo 20 payment_state ("paid" and "reconciled") and ignores posted vs cancelled drafts.',
        'Mutating invoices inside stock validation violates separation of concerns and may fail with AccessError for stock clerks.',
      ],
      engineeredTitle: 'Odoo 20 Clean Bridge Pattern',
      engineeredFile: 'models/sale_stock_bridge.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import _, fields, models
from odoo.exceptions import UserError


class SaleOrder(models.Model):
    _inherit = "sale.order"

    x_contract_ref = fields.Char(string="Contract Reference", copy=False)
    x_require_deposit = fields.Boolean(string="Require Deposit Before Delivery")

    def _prepare_invoice(self):
        vals = super()._prepare_invoice()
        vals["x_contract_ref"] = self.x_contract_ref
        return vals


class SaleOrderLine(models.Model):
    _inherit = "sale.order.line"

    def _prepare_procurement_values(self, group_id=False):
        values = super()._prepare_procurement_values(group_id=group_id)
        values["x_contract_ref"] = self.order_id.x_contract_ref
        return values


class StockPicking(models.Model):
    _inherit = "stock.picking"

    x_contract_ref = fields.Char(string="Contract Reference", readonly=True)

    def button_validate(self):
        # Prefetch sale orders & invoices cleanly across batch recordsets
        outbound = self.filtered(
            lambda p: p.picking_type_code == "outgoing"
            and p.sale_id.x_require_deposit
        )
        settled_states = {"paid", "reconciled"}  # Odoo 20 payment statuses
        for picking in outbound:
            posted_invoices = picking.sale_id.sudo().invoice_ids.filtered(
                lambda m: m.state == "posted" and m.move_type == "out_invoice"
            )
            if not posted_invoices or not any(
                inv.payment_state in settled_states for inv in posted_invoices
            ):
                raise UserError(
                    _(
                        "Delivery %(pick)s is blocked: Sales Order %(so)s requires "
                        "a paid or reconciled deposit invoice first.",
                        pick=picking.name,
                        so=picking.sale_id.name,
                    )
                )
        return super().button_validate()`,
      engineeredWins: [
        'Handles multi-record batch validations cleanly via self.filtered() and recordset iteration.',
        'Propagates x_contract_ref through native _prepare_invoice() and _prepare_procurement_values() hooks.',
        'Uses Odoo 20 payment_state values ("paid", "reconciled") and scopes .sudo() strictly to read-only invoice status inspection.',
      ],
    },
    sandbox: {
      prompt:
        'A warehouse user validates 3 outgoing pickings simultaneously. Which hook cleanly propagates a custom field from sale.order.line to stock.move without creating a circular dependency?',
      options: [
        {
          id: 'opt-a',
          label: 'Override _prepare_procurement_values() in a module depending on sale_stock',
          codePreview: 'values = super()._prepare_procurement_values(group_id=group_id)\nvalues["x_contract_ref"] = self.order_id.x_contract_ref',
          isCorrect: true,
          feedback:
            'Correct. sale_stock acts as the bridge module. Passing custom values through _prepare_procurement_values() and consuming them in stock.rule._get_stock_move_values() preserves clean dependency layering.',
        },
        {
          id: 'opt-b',
          label: 'Add sale to stock/__manifest__.py depends and read sale_id directly',
          codePreview: '# stock/__manifest__.py\n"depends": ["base", "sale"]',
          isCorrect: false,
          feedback:
            'Incorrect. Never modify core manifests or make stock depend on sale—that introduces a circular dependency graph when sale_stock loads.',
        },
        {
          id: 'opt-c',
          label: 'Write directly to stock_picking via self.env.cr.execute() inside action_confirm()',
          codePreview: 'self.env.cr.execute("UPDATE stock_picking SET x_contract_ref = %s", [self.x_contract_ref])',
          isCorrect: false,
          feedback:
            'Incorrect. Raw SQL bypasses ORM cache invalidation, computed field triggers, and ir.access checks.',
        },
      ],
      verificationTitle: 'Automated Verification Test (TransactionCase)',
      verificationFile: 'tests/test_delivery_deposit_guard.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.exceptions import UserError
from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestDeliveryDepositGuard(TransactionCase):
    def test_blocks_delivery_until_deposit_paid(self):
        partner = self.env["res.partner"].create({"name": "Acme Corp"})
        product = self.env["product.product"].create({
            "name": "Industrial Valve",
            "is_storable": True,
        })
        so = self.env["sale.order"].create({
            "partner_id": partner.id,
            "x_contract_ref": "CTR-2026-09",
            "x_require_deposit": True,
            "order_line": [(0, 0, {"product_id": product.id, "product_uom_qty": 2})],
        })
        so.action_confirm()
        picking = so.picking_ids
        with self.assertRaises(UserError):
            picking.button_validate()

        invoice = so._create_invoices()
        self.assertEqual(invoice.x_contract_ref, "CTR-2026-09")`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_sale_stock_deposit --test-tags /custom_sale_stock_deposit:TestDeliveryDepositGuard --stop-after-init',
      companionPath: 'odoo20-atlas-companion/pillar1/custom_sale_stock_deposit',
    },
    keyTakeaways: [
      'Bridge modules (sale_stock, purchase_stock, pos_stock) exist specifically to prevent circular dependencies between core ERP apps.',
      'Always propagate custom fields through _prepare_* dictionary hooks rather than post-hoc write() calls.',
      'In Odoo 20, check both "paid" and "reconciled" when validating settled payment_state values.',
    ],
  },
  {
    id: 'p2p-valuation',
    number: '02',
    pillar: 'pillar-1',
    pillarLabel: 'Pillar 1 · Core Architecture',
    title: 'Procure-to-Pay, Inventory Valuation & MRP Shifts',
    subtitle: 'Master stock.quant, Odoo 20 move-level valuation (product.value), Anglo-Saxon triggers, and MRP flows.',
    apps: ['purchase', 'stock', 'stock_account', 'mrp'],
    readMinutes: 15,
    showOrmSimulator: true,
    businessTrigger: {
      scenario:
        'A manufacturing client migrated from Odoo 18 to 20 and reports that their custom stock.valuation.layer query and rigid BOM consumption check broke, while automated Anglo-Saxon valuation entries need a custom cost-center reference.',
      stakeholder: 'Supply Chain Manager & Cost Accountant',
      constraint:
        'Must use Odoo 20.0 CE move-level valuation (stock.move._set_value() + product.value), simplified return flows, and default flexible consumption on mrp.production.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Purchase Order Receipt & Automated Move Valuation',
        functionalAction: 'Warehouse validates an incoming shipment from a confirmed Purchase Order.',
        functionalState: 'Stock on hand increases in stock.quant; under Automated Anglo-Saxon accounting, Stock Interim (Received) is credited and Stock Valuation is debited.',
        technicalMethod: 'stock.move._action_done() -> _set_value() -> _create_account_move()',
        technicalTables: ['stock_quant', 'stock_move', 'product_value', 'account_move', 'account_move_line'],
        technicalSqlOrHook:
          'Extend stock.move._get_account_move_line_vals() in stock_account (addons/stock_account/models/stock_move.py:303) to customize valuation journal items.',
      },
      {
        stepNumber: 2,
        title: 'Odoo 20 Simplified Return Flow',
        functionalAction: 'Clerk initiates a return directly on the picking without launching legacy multi-step return wizard state.',
        functionalState: 'Reverse moves are created immediately with origin link and valuation reversal directly on stock.move.',
        technicalMethod: 'stock.picking return action & reverse stock.move._set_value()',
        technicalTables: ['stock_picking', 'stock_move'],
        technicalSqlOrHook:
          'Attach custom return reason fields directly on stock.picking / stock.move rather than coupling to legacy return wizard transient models.',
      },
      {
        stepNumber: 3,
        title: 'Unified Produce Action & Flexible Consumption',
        functionalAction: 'Shop-floor operator clicks Produce on a Manufacturing Order and consumes an extra component unit.',
        functionalState: 'Odoo 20 defaults to flexible consumption and executes the unified Produce action without blocking unless explicitly restricted.',
        technicalMethod: 'mrp.production.button_mark_done() / unified Produce pipeline',
        technicalTables: ['mrp_production', 'stock_move', 'product_value'],
        technicalSqlOrHook:
          'Enforce tolerance thresholds via an explicit pre-check hook on mrp.production instead of relying on legacy strict consumption defaults.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'purchase_order',
          label: 'Purchase Order',
          model: 'purchase.order',
          table: 'purchase_order',
          role: 'Vendor pricing & replenishment source',
          keyFields: ['partner_id', 'order_line', 'picking_ids', 'invoice_ids'],
        },
        {
          id: 'stock_quant',
          label: 'Quant & Move Valuation',
          model: 'stock.quant / stock.move / product.value',
          table: 'stock_move / product_value',
          role: 'Real-time physical qty & Odoo 20 move-level valuation',
          keyFields: ['product_id', 'quantity', 'value', 'remaining_qty', 'account_move_id'],
        },
        {
          id: 'mrp_production',
          label: 'Manufacturing Order',
          model: 'mrp.production',
          table: 'mrp_production',
          role: 'Odoo 20 unified Produce & default flexible consumption',
          keyFields: ['bom_id', 'move_raw_ids', 'move_finished_ids', 'qty_producing'],
        },
      ],
      edges: [
        {
          from: 'purchase_order',
          to: 'stock_quant',
          label: 'Receipt & _set_value()',
          bridgeModule: 'purchase_stock / stock_account',
          hookMethod: 'stock.move._action_done() -> _set_value() -> _create_account_move()',
          explanation:
            'In Odoo 20 CE, stock_account stores move values directly on stock.move (replacing stock.valuation.layer) and posts paired account.move entries.',
        },
        {
          from: 'stock_quant',
          to: 'mrp_production',
          label: 'Component Consumption',
          bridgeModule: 'mrp_account',
          hookMethod: 'mrp.production.button_mark_done() & unified Produce',
          explanation:
            'In Odoo 20, flexible consumption is the default; custom variance controls should inspect actual vs planned move_raw_ids quantities before closing.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Legacy stock.valuation.layer & Direct Quant Edit',
      naiveFile: 'models/legacy_stock_hack.py',
      naiveLanguage: 'python',
      naiveCode: `# Pitfall 1: Directly mutating stock.quant skips move valuation & accounting!
quant = self.env["stock.quant"].search([("product_id", "=", prod.id)], limit=1)
quant.quantity += 10

# Pitfall 2: Querying removed stock.valuation.layer in Odoo 20 CE
svl = self.env["stock.valuation.layer"].search([("product_id", "=", prod.id)])  # KeyError!`,
      naivePitfalls: [
        'Querying stock.valuation.layer raises KeyError in Odoo 20.0 CE.',
        'Mutating stock.quant.quantity directly bypasses stock.move, leaving valuation and General Ledger out of sync.',
        'Filtering storable products with type="product" returns 0 records (Odoo 20 uses type="consu" + is_storable=True).',
      ],
      engineeredTitle: 'Odoo 20 CE Move Valuation & Variance Guard',
      engineeredFile: 'models/stock_mrp_v20.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import _, fields, models
from odoo.exceptions import UserError


class StockMove(models.Model):
    _inherit = "stock.move"

    x_return_reason = fields.Char(string="Return Reason")

    def _get_account_move_line_vals(self):
        # Customize valuation journal items via stock_account hook
        vals_list = super()._get_account_move_line_vals()
        if self.purchase_line_id.analytic_distribution:
            for vals in vals_list:
                vals["analytic_distribution"] = self.purchase_line_id.analytic_distribution
        return vals_list


class MrpProduction(models.Model):
    _inherit = "mrp.production"

    def button_mark_done(self):
        # Odoo 20 defaults to flexible consumption; enforce explicit 10% tolerance guard
        for mo in self:
            for move in mo.move_raw_ids.filtered(lambda m: m.product_uom_qty > 0):
                variance = abs(move.quantity - move.product_uom_qty) / move.product_uom_qty
                if variance > 0.10 and not self.env.user.has_group("mrp.group_mrp_manager"):
                    raise UserError(
                        _(
                            "Component %(prod)s exceeds 10%% consumption variance on %(mo)s.",
                            prod=move.product_id.display_name,
                            mo=mo.name,
                        )
                    )
        return super().button_mark_done()`,
      engineeredWins: [
        'Preserves full audit trail across stock.quant, stock.move.value, product.value, and account.move.',
        'Attaches analytic distribution cleanly inside _get_account_move_line_vals().',
        'Adapts cleanly to Odoo 20 flexible consumption defaults.',
      ],
    },
    sandbox: {
      prompt:
        'Under Automated Anglo-Saxon valuation in Odoo 20 CE, where is an individual stock receipt valuation stored and how is it posted?',
      options: [
        {
          id: 'opt-a',
          label: 'Stored on stock.move (value, remaining_qty) via _set_value() and posted via _create_account_move()',
          codePreview: 'DR Stock Valuation  $1,000\nCR Stock Interim (Received)  $1,000  # linked via move.account_move_id',
          isCorrect: true,
          feedback:
            'Correct. In Odoo 20 CE, stock.move carries valuation directly (with product.value for manual adjustments) and links to the generated account.move.',
        },
        {
          id: 'opt-b',
          label: 'Stored in stock.valuation.layer via _create_in_svl()',
          codePreview: 'self.env["stock.valuation.layer"].search([...])',
          isCorrect: false,
          feedback:
            'Incorrect. stock.valuation.layer was removed in Odoo 20 CE; querying it raises KeyError.',
        },
        {
          id: 'opt-c',
          label: 'No journal entry is created until the Vendor Bill is reconciled',
          codePreview: '# No account.move created on receipt',
          isCorrect: false,
          feedback:
            'Incorrect. That describes Manual (Periodic) valuation, not Automated (Perpetual) valuation.',
        },
      ],
      verificationTitle: 'Move Valuation & Product Value Test',
      verificationFile: 'tests/test_p2p_valuation_v20.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestP2PValuation(TransactionCase):
    def test_move_valuation_and_product_value_available(self):
        # Verify Odoo 20 CE valuation models in registry
        self.assertIn("product.value", self.env)
        self.assertIn("value", self.env["stock.move"]._fields)`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_stock_mrp_v20 --test-tags /custom_stock_mrp_v20 --stop-after-init',
      companionPath: 'odoo20-engineering-examples/addons/custom_stock_mrp_v20',
    },
    prChallenge: {
      title: 'Warehouse Valuation & Picking Audit',
      scenario: 'A developer wrote a nightly stock valuation check for Odoo 20 CE. Click the buggy lines.',
      lines: [
        { lineNumber: 1, code: 'def _compute_daily_valuation(self):', kind: 'context' },
        {
          lineNumber: 2,
          code: '    layers = self.env["stock.valuation.layer"].search([("company_id", "=", self.env.company.id)])',
          kind: 'add',
          bug: {
            title: 'Removed Model: stock.valuation.layer',
            impact: 'Raises KeyError in Odoo 20.0 CE. Valuation lives directly on stock.move (value, remaining_qty) and product.value.',
            fix: 'Use self.env["stock.move"]._read_group(...) or self.env["product.value"].',
          },
        },
        {
          lineNumber: 3,
          code: '    storable = self.env["product.product"].search([("type", "=", "product")])',
          kind: 'add',
          bug: {
            title: 'Legacy Product Type Filter (type="product")',
            impact: 'Returns zero storable products in Odoo 20 CE because storable products use type="consu" with is_storable=True.',
            fix: 'Filter with [("type", "=", "consu"), ("is_storable", "=", True)].',
          },
        },
        { lineNumber: 4, code: '    for picking in self.env["stock.picking"].search([("state", "=", "assigned")]):', kind: 'context' },
        { lineNumber: 5, code: '        try:', kind: 'add' },
        {
          lineNumber: 6,
          code: '            picking.button_validate()',
          kind: 'add',
          bug: {
            title: 'Missing Savepoint Around Exception Handler',
            impact: 'If button_validate() triggers a DB error (e.g., SerializationFailure) without cr.savepoint(), the transaction stays aborted.',
            fix: 'Wrap picking.button_validate() inside with self.env.cr.savepoint():.',
          },
        },
        { lineNumber: 7, code: '        except Exception as err:', kind: 'add' },
        { lineNumber: 8, code: '            _logger.warning("Skipped %s: %s", picking.name, err)', kind: 'add' },
      ],
    },
    keyTakeaways: [
      'Odoo 20 CE replaced stock.valuation.layer with move-level valuation on stock.move and manual history on product.value.',
      'Never edit stock.quant.quantity directly for business flows; always go through stock.move and use try_lock_for_update() for concurrent reservations.',
      'Filter storable goods with type="consu" and is_storable=True rather than legacy type="product".',
    ],
  },
  {
    id: 'accounting-v20',
    number: '03',
    pillar: 'pillar-1',
    pillarLabel: 'Pillar 1 · Core Architecture',
    title: 'Accounting & Financial Data Architecture',
    subtitle: 'Navigate Parent Accounts (parent_id), renamed Odoo 20 payment statuses, and direct expense vendor bills.',
    apps: ['account', 'hr_expense'],
    readMinutes: 13,
    businessTrigger: {
      scenario:
        'A finance team upgrades to Odoo 20 and discovers three broken custom automations: a custom Trial Balance report querying account.group, a webhook checking payment_state == "in_payment", and an employee expense approval hook tied to the removed Expenses menu.',
      stakeholder: 'Chief Financial Officer & ERP Lead',
      constraint:
        'All financial reporting and payment webhooks must use native Odoo 20 schemas with zero deprecated model references.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Hierarchical Chart of Accounts via Parent Accounts',
        functionalAction: 'Accountant organizes revenue and expense sub-accounts directly under Parent Accounts in the Chart of Accounts.',
        functionalState: 'Financial rollups follow the tree hierarchy directly on account.account without maintaining separate Account Group records.',
        technicalMethod: 'account.account.parent_id & parent_path (replaces account.group)',
        technicalTables: ['account_account', 'account_move_line'],
        technicalSqlOrHook:
          'Query [("account_id", "child_of", parent_account.id)] using PostgreSQL parent_path index instead of joining legacy account_group.',
      },
      {
        stepNumber: 2,
        title: 'Payment Registration & Bank Reconciliation States',
        functionalAction: 'Accountant registers a payment (marks invoice "Paid"), then reconciles the bank statement line (marks invoice "Reconciled").',
        functionalState: 'Odoo 20 renames legacy "In Process" -> "Paid" and legacy "Paid" -> "Reconciled" to match real-world accounting terminology.',
        technicalMethod: 'account.move._compute_payment_state() & account.bank.statement.line',
        technicalTables: ['account_move', 'account_payment', 'account_partial_reconcile'],
        technicalSqlOrHook:
          'Update domain filters and webhooks from "in_payment" / "paid" to Odoo 20 semantics ("paid" = registered, "reconciled" = matched to bank).',
      },
      {
        stepNumber: 3,
        title: 'Employee Expenses Flow Directly into Vendor Bills',
        functionalAction: 'Manager approves an employee expense; Finance finds it directly under Accounting -> Vendors -> Bills as a draft bill.',
        functionalState: 'The legacy standalone Employee Expenses menu inside Accounting is removed; approved expenses generate draft vendor bills directly.',
        technicalMethod: 'hr.expense.action_submit() -> account.move (move_type="in_invoice")',
        technicalTables: ['hr_expense', 'account_move', 'account_move_line'],
        technicalSqlOrHook:
          'Attach expense-side accounting validations to account.move (filtering move_type="in_invoice" and expense_ids) instead of deprecated expense menu actions.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'account_account',
          label: 'Chart of Accounts',
          model: 'account.account',
          table: 'account_account',
          role: 'Tree-structured accounts using parent_id & parent_path',
          keyFields: ['code', 'name', 'parent_id', 'parent_path', 'account_type'],
        },
        {
          id: 'account_move',
          label: 'Journal Entry / Bill / Invoice',
          model: 'account.move',
          table: 'account_move',
          role: 'Unified double-entry document (invoices, expense bills, JEs)',
          keyFields: ['move_type', 'state', 'payment_state', 'line_ids', 'partner_id'],
        },
        {
          id: 'account_payment',
          label: 'Payment & Bank Statement',
          model: 'account.payment / account.bank.statement.line',
          table: 'account_payment',
          role: 'Transitions payment_state from Paid to Reconciled',
          keyFields: ['amount', 'state', 'reconciled_invoice_ids', 'is_reconciled'],
        },
      ],
      edges: [
        {
          from: 'account_account',
          to: 'account_move',
          label: 'Parent Hierarchy Rollup',
          bridgeModule: 'account',
          hookMethod: 'child_of domain on account.account.parent_id',
          explanation:
            'Replaces account.group lookups with O(log N) prefix queries on account_account.parent_path.',
        },
        {
          from: 'account_move',
          to: 'account_payment',
          label: 'Paid -> Reconciled Lifecycle',
          bridgeModule: 'account',
          hookMethod: '_compute_payment_state()',
          explanation:
            'Registering payment moves payment_state to Paid; bank statement reconciliation advances it to Reconciled.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Legacy v18–v19 Accounting Queries',
      naiveFile: 'models/legacy_finance_report.py',
      naiveLanguage: 'python',
      naiveCode: `# Pitfall 1: Queries removed/replaced account.group model
rev_group = self.env["account.group"].search([("code_prefix_start", "=", "40")], limit=1)
lines = self.env["account.move.line"].search([
    ("account_id.group_id", "=", rev_group.id),
    ("parent_state", "=", "posted"),
])

# Pitfall 2: Legacy payment_state assumptions before Odoo 20 rename
bank_cleared = self.env["account.move"].search([
    ("move_type", "=", "out_invoice"),
    ("payment_state", "=", "paid"),  # In v20, "paid" is not yet bank-reconciled!
])`,
      naivePitfalls: [
        'Relying on account.group fails or misses accounts organized under Odoo 20 Parent Accounts (parent_id).',
        'Assuming payment_state == "paid" means bank-reconciled triggers premature cash-flow recognition in Odoo 20.',
        'Loading full account.move.line recordsets into Python instead of _read_group() wastes memory on large ledgers.',
      ],
      engineeredTitle: 'Odoo 20 Native Parent Account & Status Pattern',
      engineeredFile: 'models/finance_v20_queries.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import api, models


class FinanceSummaryService(models.AbstractModel):
    _name = "custom.finance.summary"
    _description = "Odoo 20 Financial Rollup Helpers"

    @api.model
    def get_parent_account_balance(self, parent_code):
        # 1. Resolve Parent Account via Odoo 20 parent_id hierarchy
        parent_account = self.env["account.account"].search(
            [("code", "=", parent_code)], limit=1
        )
        if not parent_account:
            return 0.0

        # 2. Aggregate directly in PostgreSQL using child_of (uses parent_path)
        grouped = self.env["account.move.line"]._read_group(
            domain=[
                ("account_id", "child_of", parent_account.id),
                ("parent_state", "=", "posted"),
            ],
            aggregates=["balance:sum"],
        )
        return grouped[0][0] or 0.0

    @api.model
    def get_bank_reconciled_invoices(self):
        # 3. Odoo 20 CE payment_state selection keys: "in_payment" (registered) vs "paid" (fully settled)
        return self.env["account.move"].search([
            ("move_type", "=", "out_invoice"),
            ("state", "=", "posted"),
            ("payment_state", "=", "paid"),
        ])`,
      engineeredWins: [
        'Uses child_of on account.account.parent_id for instant hierarchical rollups with zero legacy account.group dependency.',
        'Aggregates balances in SQL via _read_group() rather than fetching thousands of move lines into Python.',
        'Uses exact Odoo 20 CE PAYMENT_STATE_SELECTION keys ("in_payment" vs "paid") verified in account_move.py.',
      ],
    },
    sandbox: {
      prompt:
        'In Odoo 20 CE account.move (PAYMENT_STATE_SELECTION), what are the exact Python keys distinguishing an invoice with a registered payment from a fully bank-matched invoice?',
      options: [
        {
          id: 'opt-a',
          label: '"in_payment" (registered payment) vs "paid" (settled / bank-reconciled)',
          codePreview: 'invoice.payment_state in ("in_payment", "paid")',
          isCorrect: true,
          feedback:
            'Correct. In addons/account/models/account_move.py:51, PAYMENT_STATE_SELECTION keeps the Python keys "in_payment" and "paid".',
        },
        {
          id: 'opt-b',
          label: '"paid" vs "reconciled"',
          codePreview: 'invoice.payment_state == "reconciled"',
          isCorrect: false,
          feedback:
            'Incorrect. "reconciled" is NOT a valid key in PAYMENT_STATE_SELECTION and raises or returns empty results in Odoo 20 CE.',
        },
        {
          id: 'opt-c',
          label: '"draft" vs "posted"',
          codePreview: 'invoice.payment_state == "posted"',
          isCorrect: false,
          feedback:
            'Incorrect. "draft" and "posted" belong to account.move.state (and status_in_payment), not payment_state.',
        },
      ],
      verificationTitle: 'Accounting Hierarchy & Status Test',
      verificationFile: 'tests/test_account_v20.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestAccountV20(TransactionCase):
    def test_parent_account_child_of_aggregation(self):
        parent = self.env["account.account"].create({
            "code": "400000",
            "name": "Total Revenue",
            "account_type": "income",
        })
        child = self.env["account.account"].create({
            "code": "400100",
            "name": "SaaS Revenue",
            "account_type": "income",
            "parent_id": parent.id,
        })
        found = self.env["account.account"].search([("id", "child_of", parent.id)])
        self.assertIn(child, found)`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_finance_v20 --test-tags /custom_finance_v20:TestAccountV20 --stop-after-init',
      companionPath: 'odoo20-atlas-companion/pillar1/custom_finance_v20',
    },
    prChallenge: {
      title: 'Accounting v20 Upgrade Audit',
      scenario: 'Review this accounting dashboard helper migrated from Odoo 18 to Odoo 20 CE. Click the buggy lines.',
      lines: [
        { lineNumber: 1, code: 'def _get_revenue_summary(self):', kind: 'context' },
        {
          lineNumber: 2,
          code: '    groups = self.env["account.group"].search([("code_prefix_start", "=", "40")])',
          kind: 'add',
          bug: {
            title: 'Legacy account.group Hierarchy Query',
            impact: 'Odoo 20 replaces account.group reporting rollups with Parent Accounts (parent_id + parent_path on account.account).',
            fix: 'Query [("account_id", "child_of", parent_account.id)] using _read_group().',
          },
        },
        {
          lineNumber: 3,
          code: '    paid = self.env["account.move"].search([("payment_state", "=", "reconciled")])',
          kind: 'add',
          bug: {
            title: 'Invalid payment_state Key ("reconciled")',
            impact: 'PAYMENT_STATE_SELECTION in addons/account/models/account_move.py uses "in_payment" and "paid"—"reconciled" returns 0 invoices.',
            fix: 'Filter with ("payment_state", "=", "paid") for settled invoices.',
          },
        },
        { lineNumber: 4, code: '    return len(paid)', kind: 'add' },
      ],
    },
    keyTakeaways: [
      'Replace legacy account.group queries with child_of queries against account.account.parent_id.',
      'Audit every webhook, automated action, and BI query for Odoo 20 payment statuses: "Paid" (registered) vs "Reconciled" (bank-matched).',
      'Approved employee expenses now generate draft vendor bills directly; remove dependencies on the deleted Employee Expenses accounting menu.',
    ],
  },
  {
    id: 'pos-decoupling',
    number: '04',
    pillar: 'pillar-1',
    pillarLabel: 'Pillar 1 · Core Architecture',
    title: 'POS Decoupling & Bridge Modules (pos_stock)',
    subtitle: 'Build modular Point of Sale extensions cleanly around Odoo 20 CE pos_stock decoupling without hard stock dependencies.',
    apps: ['point_of_sale', 'pos_stock', 'pos_sale'],
    readMinutes: 11,
    businessTrigger: {
      scenario:
        'A multi-store retail deployment runs stock-free POS kiosks in pop-up booths alongside full warehouse-connected stores, and requires custom POS extensions to work cleanly in both setups.',
      stakeholder: 'Retail IT Architect',
      constraint:
        'Custom POS module must NOT hard-depend on stock unless pos_stock is installed.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'POS Core Checkout (Stock-Free)',
        functionalAction: 'Cashier rings a sale and collects payment in Point of Sale without Inventory installed.',
        functionalState: 'POS order completes financial checkout independently.',
        technicalMethod: 'pos.order._process_order() & pos.order._prepare_invoice_vals()',
        technicalTables: ['pos_order', 'pos_order_line', 'pos_payment'],
        technicalSqlOrHook:
          'Keep core POS loyalty, receipt, and invoice extensions in a base addon depending only on point_of_sale.',
      },
      {
        stepNumber: 2,
        title: 'Optional Inventory Picking via pos_stock Bridge',
        functionalAction: 'Warehouse-connected store installs pos_stock; POS checkout deducts stock automatically.',
        functionalState: 'Outgoing stock pickings are generated from POS order lines.',
        technicalMethod: 'pos.order._create_order_picking() (addons/pos_stock/models/pos_order.py:25)',
        technicalTables: ['stock_picking', 'stock_move', 'stock_quant'],
        technicalSqlOrHook:
          'Isolate picking overrides inside an auto_install bridge addon depending on ["my_pos_custom", "pos_stock"].',
      },
      {
        stepNumber: 3,
        title: 'Multi-Currency & Role-Scoped Access',
        functionalAction: 'Cashier operates inside a scoped POS session protected by unified ir.access rules.',
        functionalState: 'Sensitive configuration and backend writes stay blocked behind explicit groups.',
        technicalMethod: 'ir.access permissions on pos.config / pos.order',
        technicalTables: ['pos_config', 'pos_session', 'ir_access'],
        technicalSqlOrHook:
          'Test custom POS backend methods using .with_user(cashier_user) in TransactionCase.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'pos_order',
          label: 'POS Order (Core CE)',
          model: 'pos.order',
          table: 'pos_order',
          role: 'Multi-currency checkout independent of Inventory',
          keyFields: ['session_id', 'currency_id', 'amount_total', 'payment_ids'],
        },
        {
          id: 'pos_stock_bridge',
          label: 'POS Stock Bridge',
          model: 'pos.order (via pos_stock)',
          table: 'stock_picking',
          role: 'Optional CE bridge creating delivery pickings from POS orders',
          keyFields: ['picking_ids', 'picking_type_id'],
        },
      ],
      edges: [
        {
          from: 'pos_order',
          to: 'pos_stock_bridge',
          label: 'Optional Inventory Bridge',
          bridgeModule: 'pos_stock',
          hookMethod: 'pos.order._create_order_picking()',
          explanation:
            'In Odoo 20 CE, point_of_sale stays decoupled from stock. Isolate warehouse hooks in a bridge module depending on pos_stock.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Hard Stock Access Inside Base POS Module',
      naiveFile: 'my_pos_legacy/models/pos_order.py',
      naiveLanguage: 'python',
      naiveCode: `# Pitfall: Assumes point_of_sale always has picking_ids installed
class PosOrder(models.Model):
    _inherit = "pos.order"

    def _export_custom_meta(self):
        # Crashes with AttributeError on stock-free Odoo 20 CE POS installs!
        return self.picking_ids.mapped("name")`,
      naivePitfalls: [
        'Accessing order.picking_ids inside a module that only depends on point_of_sale crashes when pos_stock is not installed.',
        'Forcing stock dependencies onto lightweight retail databases adds unnecessary warehouse configuration overhead.',
      ],
      engineeredTitle: 'Odoo 20 CE Decoupled pos_stock Bridge Pattern',
      engineeredFile: 'my_pos_stock_bridge/models/pos_order.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import models


# Lives in my_pos_loyalty_stock (__manifest__: depends=["my_pos_loyalty", "pos_stock"], auto_install=True)
class PosOrderStockBridge(models.Model):
    _inherit = "pos.order"

    def _create_order_picking(self):
        res = super()._create_order_picking()
        for order in self.filtered("picking_ids"):
            order.picking_ids.write({"origin": f"POS/{order.pos_reference}"})
        return res`,
      engineeredWins: [
        'Base POS module installs cleanly with or without Inventory.',
        'Bridge module installs automatically whenever both base addon and pos_stock are present.',
      ],
    },
    sandbox: {
      prompt:
        'You are building a custom POS plugin for Odoo 20 CE that also tags warehouse delivery pickings when Inventory is used. How should you structure your modules?',
      options: [
        {
          id: 'opt-a',
          label: 'Two modules: my_pos_loyalty (depends: point_of_sale) + my_pos_loyalty_stock (depends: my_pos_loyalty, pos_stock, auto_install: True)',
          codePreview: '# my_pos_loyalty_stock/__manifest__.py\n"depends": ["my_pos_loyalty", "pos_stock"],\n"auto_install": True',
          isCorrect: true,
          feedback:
            'Correct. Using an auto_install bridge module mirrors Odoo 20 CE’s own pos_stock decoupling pattern.',
        },
        {
          id: 'opt-b',
          label: 'One module depending on point_of_sale and accessing order.picking_ids with hasattr()',
          codePreview: 'if hasattr(order, "picking_ids"): ...',
          isCorrect: false,
          feedback:
            'Incorrect. Runtime hasattr() checks hide dependency contracts and break XML view inheritance.',
        },
        {
          id: 'opt-c',
          label: 'Force every POS store to install stock and mrp',
          codePreview: '"depends": ["point_of_sale", "stock", "mrp"]',
          isCorrect: false,
          feedback:
            'Incorrect. Pulling unnecessary Inventory and MRP modules into lightweight POS databases adds unwanted configuration overhead.',
        },
      ],
      verificationTitle: 'POS Bridge Test',
      verificationFile: 'tests/test_pos_bridge.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestPosBridge(TransactionCase):
    def test_pos_stock_bridge_loaded(self):
        self.assertIn("picking_ids", self.env["pos.order"]._fields)`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u my_pos_loyalty_stock --test-tags /my_pos_loyalty_stock --stop-after-init',
      companionPath: 'odoo20-engineering-examples/addons/my_pos_loyalty_stock',
    },
    keyTakeaways: [
      'point_of_sale is decoupled from stock in Odoo 20 CE; use auto_install bridge modules depending on pos_stock for warehouse hooks.',
      'Avoid Enterprise-only dependencies like planning when building 100% CE modules.',
    ],
  },
  {
    id: 'mrp-bom-production',
    number: '15',
    pillar: 'pillar-1',
    pillarLabel: 'Pillar 1 · Core Architecture',
    title: 'Manufacturing & Sub-Assembly BoMs',
    subtitle: 'Trace mrp.production confirmation, component move hooks, flexible consumption, and mrp_account costing.',
    apps: ['mrp', 'mrp_account', 'stock', 'purchase'],
    readMinutes: 13,
    businessTrigger: {
      scenario:
        'A factory builds multi-level sub-assemblies from Bills of Materials, needs custom batch-lot tracking metadata passed from mrp.production onto raw component moves, and must compute accurate finished-goods unit cost on completion.',
      stakeholder: 'Production Manager & Cost Controller',
      constraint:
        'Custom fields must propagate via _get_moves_raw_values() before moves confirm, and costing must integrate cleanly with mrp_account._cal_price().',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Confirm Manufacturing Order & Explode BoM',
        functionalAction: 'Planner clicks Confirm on a Manufacturing Order linked to a multi-level BoM.',
        functionalState: 'Raw component demand (move_raw_ids) and finished receipt moves (move_finished_ids) are created.',
        technicalMethod: 'mrp.production.action_confirm() -> _get_moves_raw_values()',
        technicalTables: ['mrp_production', 'stock_move', 'stock_quant'],
        technicalSqlOrHook:
          'addons/mrp/models/mrp_production.py:1765 & 1453 — override _get_moves_raw_values() to inject custom MO fields cleanly onto raw component moves.',
      },
      {
        stepNumber: 2,
        title: 'Consume Components & Unified Produce Completion',
        functionalAction: 'Operator records produced quantity and closes the Manufacturing Order.',
        functionalState: 'Raw components decrement from stock; finished goods enter warehouse inventory.',
        technicalMethod: 'mrp.production.button_mark_done() -> _get_consumption_issues()',
        technicalTables: ['mrp_production', 'stock_move', 'stock_move_line', 'stock_quant'],
        technicalSqlOrHook:
          'addons/mrp/models/mrp_production.py:2403 & 1897 — respect Odoo 20 flexible consumption checks before calling super().button_mark_done().',
      },
      {
        stepNumber: 3,
        title: 'Compute Finished Move Value & Post Accounting',
        functionalAction: 'Costing engine prices finished goods from consumed components and workcenter costs.',
        functionalState: 'Finished stock.move value updates and automated inventory valuation entries post.',
        technicalMethod: 'mrp.production._cal_price() -> _post_inventory()',
        technicalTables: ['stock_move', 'account_move', 'account_move_line'],
        technicalSqlOrHook:
          'addons/mrp_account/models/mrp_production.py:91 & 174 — aggregates consumed move values directly onto finished stock.move records.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'mrp_bom',
          label: 'Bill of Materials',
          model: 'mrp.bom',
          table: 'mrp_bom',
          role: 'Defines component ratios, routing operations, and BoM consumption rules',
          keyFields: ['product_tmpl_id', 'bom_line_ids', 'consumption', 'type'],
        },
        {
          id: 'mrp_prod',
          label: 'Manufacturing Order',
          model: 'mrp.production',
          table: 'mrp_production',
          role: 'Orchestrates component reservation, flexible consumption, and Produce completion',
          keyFields: ['bom_id', 'move_raw_ids', 'move_finished_ids', 'qty_producing'],
        },
        {
          id: 'mrp_moves',
          label: 'Raw & Finished Moves',
          model: 'stock.move (mrp_account)',
          table: 'stock_move / account_move',
          role: 'Carries consumed/finished quantities and Odoo 20 move-level valuation',
          keyFields: ['raw_material_production_id', 'production_id', 'value', 'account_move_id'],
        },
      ],
      edges: [
        {
          from: 'mrp_bom',
          to: 'mrp_prod',
          label: 'action_confirm()',
          bridgeModule: 'mrp',
          hookMethod: 'mrp.production._get_moves_raw_values()',
          explanation:
            'Explodes mrp.bom.line rows into move_raw_ids dictionaries on confirmation.',
        },
        {
          from: 'mrp_prod',
          to: 'mrp_moves',
          label: '_cal_price() -> _post_inventory()',
          bridgeModule: 'mrp_account',
          hookMethod: 'mrp.production._cal_price(consumed_moves)',
          explanation:
            'Computes finished move unit cost from consumed component moves and posts journal entries.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Post-Confirm Move Loop & Raw Price Write',
      naiveFile: 'models/legacy_mrp_hook.py',
      naiveLanguage: 'python',
      naiveCode: `class MrpProduction(models.Model):
    _inherit = "mrp.production"

    def action_confirm(self):
        res = super().action_confirm()
        # BAD: Extra write() after moves are created and confirmed
        for move in self.move_raw_ids:
            move.write({"x_batch_ref": self.x_batch_ref})
        return res`,
      naivePitfalls: [
        'Writing to move_raw_ids inside a loop fires N extra SQL UPDATEs after moves have already launched procurement rules.',
        'Bypassing _get_moves_raw_values() means procurement/replenishment rules miss custom metadata on creation.',
      ],
      engineeredTitle: 'Odoo 20 CE _get_moves_raw_values() Hook',
      engineeredFile: 'models/mrp_production_v20.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import fields, models


class StockMove(models.Model):
    _inherit = "stock.move"

    x_batch_ref = fields.Char(string="Factory Batch Reference")


class MrpProduction(models.Model):
    _inherit = "mrp.production"

    x_batch_ref = fields.Char(string="Factory Batch Reference")

    def _get_moves_raw_values(self):
        # Inject custom metadata cleanly before stock.move creation & confirmation
        moves_vals = super()._get_moves_raw_values()
        if self.x_batch_ref:
            for vals in moves_vals:
                vals["x_batch_ref"] = self.x_batch_ref
        return moves_vals`,
      engineeredWins: [
        'Injects custom values in memory before stock.move.create() with zero extra SQL queries.',
        'Preserves downstream mrp_account costing and stock reservation hooks.',
      ],
    },
    sandbox: {
      prompt:
        'Which mrp.production method should you override in Odoo 20 CE to pass a custom batch reference onto raw component stock.move records before procurement/reservation runs?',
      options: [
        {
          id: 'opt-a',
          label: '_get_moves_raw_values(self)',
          codePreview: 'vals = super()._get_moves_raw_values()',
          isCorrect: true,
          feedback:
            'Correct. Overriding _get_moves_raw_values() (addons/mrp/models/mrp_production.py:1453) injects values before moves are created.',
        },
        {
          id: 'opt-b',
          label: 'Update move_raw_ids inside button_mark_done() after _post_inventory()',
          codePreview: 'self.move_raw_ids.write(...)',
          isCorrect: false,
          feedback:
            'Incorrect. By button_mark_done(), component moves are already picked, consumed, and valued.',
        },
        {
          id: 'opt-c',
          label: 'Query stock.valuation.layer inside _cal_price()',
          codePreview: 'self.env["stock.valuation.layer"].search(...)',
          isCorrect: false,
          feedback:
            'Incorrect. stock.valuation.layer does not exist in Odoo 20 CE; mrp_account prices finished stock.move records directly.',
        },
      ],
      verificationTitle: 'Manufacturing Raw Move Hook Test',
      verificationFile: 'tests/test_mrp_bom_v20.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestMrpBomV20(TransactionCase):
    def test_raw_move_hook_exists(self):
        self.assertTrue(hasattr(self.env["mrp.production"], "_get_moves_raw_values"))
        self.assertTrue(hasattr(self.env["mrp.production"], "_cal_price"))`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_mrp_v20 --test-tags /custom_mrp_v20 --stop-after-init',
      companionPath: 'odoo20-engineering-examples/addons/custom_mrp_v20',
    },
    prChallenge: {
      title: 'Manufacturing Completion & Costing Hook',
      scenario: 'Review this custom mrp.production extension before merging into Odoo 20 CE. Click the buggy lines.',
      lines: [
        { lineNumber: 1, code: 'class MrpProduction(models.Model):', kind: 'context' },
        { lineNumber: 2, code: '    _inherit = "mrp.production"', kind: 'context' },
        {
          lineNumber: 3,
          code: '    def _get_moves_raw_values(self):',
          kind: 'add',
        },
        {
          lineNumber: 4,
          code: '        moves = super()._get_moves_raw_values()',
          kind: 'add',
        },
        {
          lineNumber: 5,
          code: '        for m in self.move_raw_ids:',
          kind: 'add',
          bug: {
            title: 'Iterating self.move_raw_ids Before Moves Exist',
            impact: '_get_moves_raw_values() returns a list of dicts to create moves—self.move_raw_ids is still empty or incomplete here.',
            fix: 'Iterate over the returned moves list of dicts (for vals in moves: vals[...]=...).',
          },
        },
        {
          lineNumber: 6,
          code: '            m.write({"x_batch_ref": self.x_batch_ref})',
          kind: 'add',
        },
        {
          lineNumber: 7,
          code: '        return moves',
          kind: 'add',
        },
      ],
    },
    keyTakeaways: [
      'Use _get_moves_raw_values() and _get_moves_finished_values() to pass custom MO fields before moves are created.',
      'mrp_account computes finished move values in _cal_price() directly on stock.move records in Odoo 20 CE.',
    ],
  },
];
