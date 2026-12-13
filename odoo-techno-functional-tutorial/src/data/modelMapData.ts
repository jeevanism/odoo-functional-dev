import { ModelMapEdge, ModelMapNode } from '../types/curriculum';

export const MODEL_MAP_NODES: ModelMapNode[] = [
  {
    id: 'sale_order',
    model: 'sale.order',
    label: 'Sales Order',
    module: 'sale',
    table: 'sale_order',
    flow: 'o2c',
    x: 130,
    y: 120,
    description: 'Commercial quotation & confirmed sales agreement driving deliveries and customer invoices.',
    v20Notes: 'Uses unified ir.access rules and propagates custom metadata through _prepare_invoice() and sale_stock hooks.',
    keyFields: [
      { name: 'order_line', type: 'One2many', note: 'sale.order.line items' },
      { name: 'picking_ids', type: 'One2many', note: 'Injected by sale_stock bridge' },
      { name: 'invoice_ids', type: 'Many2many', note: 'Linked customer invoices' },
      { name: 'state', type: 'Selection', note: 'draft -> sent -> sale -> cancel' },
    ],
    lessonId: 'o2c-backbone',
  },
  {
    id: 'purchase_order',
    model: 'purchase.order',
    label: 'Purchase Order',
    module: 'purchase',
    table: 'purchase_order',
    flow: 'p2p',
    x: 130,
    y: 350,
    description: 'Vendor RFQ & confirmed purchase order generating incoming warehouse receipts and vendor bills.',
    v20Notes: 'Integrates with Odoo 20 simplified returns and automated Anglo-Saxon valuation layers.',
    keyFields: [
      { name: 'order_line', type: 'One2many', note: 'purchase.order.line items' },
      { name: 'picking_ids', type: 'Many2many', note: 'Injected by purchase_stock bridge' },
      { name: 'invoice_ids', type: 'Many2many', note: 'Linked vendor bills (in_invoice)' },
    ],
    lessonId: 'p2p-valuation',
  },
  {
    id: 'stock_picking',
    model: 'stock.picking',
    label: 'Stock Picking & Moves',
    module: 'stock',
    table: 'stock_picking / stock_move',
    flow: 'o2c',
    x: 470,
    y: 120,
    description: 'Warehouse transfer document grouping stock.move and detailed stock.move.line reservations.',
    v20Notes: 'Odoo 20 introduces a simplified direct return flow replacing the legacy multi-step return wizard.',
    keyFields: [
      { name: 'move_ids', type: 'One2many', note: 'Demand & product moves' },
      { name: 'move_line_ids', type: 'One2many', note: 'Lot/Serial & exact location lines' },
      { name: 'sale_id', type: 'Many2one', note: 'Added by sale_stock bridge' },
      { name: 'picking_type_code', type: 'Selection', note: 'incoming / outgoing / internal' },
    ],
    lessonId: 'o2c-backbone',
  },
  {
    id: 'stock_valuation',
    model: 'stock.move / product.value',
    label: 'Quant & Move Valuation',
    module: 'stock_account',
    table: 'stock_quant / stock_move / product_value',
    flow: 'p2p',
    x: 470,
    y: 350,
    description:
      'In Odoo 20.0 CE, stock.valuation.layer is replaced: stock.move holds value/remaining_qty directly and product.value tracks manual cost overrides.',
    v20Notes:
      'stock.move._action_done() runs _set_value() and _create_account_move() for automated Anglo-Saxon or Continental entries.',
    keyFields: [
      { name: 'value', type: 'Monetary', note: 'Move valuation stored on stock.move' },
      { name: 'remaining_qty', type: 'Float', note: 'Remaining FIFO/unconsumed quantity' },
      { name: 'account_move_id', type: 'Many2one', note: 'Auto-posted valuation JE' },
    ],
    lessonId: 'p2p-valuation',
  },
  {
    id: 'mrp_production',
    model: 'mrp.production',
    label: 'Manufacturing Order',
    module: 'mrp',
    table: 'mrp_production',
    flow: 'p2p',
    x: 470,
    y: 530,
    description: 'Transforms raw component stock moves into finished goods according to a Bill of Materials.',
    v20Notes: 'Odoo 20 introduces unified Produce actions and defaults to flexible component consumption.',
    keyFields: [
      { name: 'move_raw_ids', type: 'One2many', note: 'Component consumption moves' },
      { name: 'move_finished_ids', type: 'One2many', note: 'Finished product moves' },
      { name: 'qty_producing', type: 'Float', note: 'Unified Produce target quantity' },
    ],
    lessonId: 'p2p-valuation',
  },
  {
    id: 'account_move',
    model: 'account.move',
    label: 'Invoice / Bill / Journal Entry',
    module: 'account',
    table: 'account_move / account_move_line',
    flow: 'accounting',
    x: 830,
    y: 190,
    description: 'Unified double-entry accounting ledger for customer invoices, vendor bills, expense bills, and journal entries.',
    v20Notes: 'Approved employee expenses generate draft vendor bills directly; Python payment_state keys use in_payment and paid.',
    keyFields: [
      { name: 'move_type', type: 'Selection', note: 'entry, out_invoice, in_invoice, refunds' },
      { name: 'payment_state', type: 'Selection', note: 'not_paid -> in_payment -> paid' },
      { name: 'line_ids', type: 'One2many', note: 'Balanced debit/credit journal items' },
    ],
    lessonId: 'accounting-v20',
  },
  {
    id: 'account_account',
    model: 'account.account',
    label: 'Parent Account Hierarchy',
    module: 'account',
    table: 'account_account',
    flow: 'accounting',
    x: 830,
    y: 380,
    description: 'Chart of Accounts structured natively as a parent-child tree for financial reporting rollups.',
    v20Notes: 'Odoo 20 replaces legacy account.group queries with Parent Accounts (parent_id + parent_path).',
    keyFields: [
      { name: 'code', type: 'Char', note: 'Account code (e.g. 400100)' },
      { name: 'parent_id', type: 'Many2one', note: 'Parent account replacing account.group' },
      { name: 'parent_path', type: 'Char', note: 'Indexed tree path for child_of queries' },
    ],
    lessonId: 'accounting-v20',
  },
  {
    id: 'pos_order',
    model: 'pos.order',
    label: 'POS Order (Decoupled)',
    module: 'point_of_sale',
    table: 'pos_order',
    flow: 'pos',
    x: 830,
    y: 530,
    description: 'Multi-currency point-of-sale checkout decoupled from Inventory in Odoo 20.0 CE.',
    v20Notes: 'Decoupled from Inventory in Odoo 20 CE; warehouse pickings only fire when the pos_stock bridge module is installed.',
    keyFields: [
      { name: 'session_id', type: 'Many2one', note: 'Active POS session' },
      { name: 'currency_id', type: 'Many2one', note: 'Multi-currency checkout support' },
      { name: 'account_move', type: 'Many2one', note: 'Optional customer invoice' },
    ],
    lessonId: 'service-planning-pos',
  },
];

export const MODEL_MAP_EDGES: ModelMapEdge[] = [
  {
    id: 'edge-so-picking',
    from: 'sale_order',
    to: 'stock_picking',
    flow: 'o2c',
    label: '_action_launch_stock_rule()',
    bridgeModule: 'sale_stock',
    method: 'sale.order.line._prepare_procurement_values()',
    summary:
      'Bridge hook translating confirmed Sales Order lines into warehouse procurement rules and delivery pickings without circular dependencies.',
    codeSnippet: `class SaleOrderLine(models.Model):
    _inherit = "sale.order.line"

    def _prepare_procurement_values(self, group_id=False):
        values = super()._prepare_procurement_values(group_id=group_id)
        values["x_contract_ref"] = self.order_id.x_contract_ref
        return values`,
    lessonId: 'o2c-backbone',
  },
  {
    id: 'edge-so-invoice',
    from: 'sale_order',
    to: 'account_move',
    flow: 'o2c',
    label: '_prepare_invoice()',
    bridgeModule: 'sale',
    method: 'sale.order._prepare_invoice()',
    summary:
      'Declarative dictionary hook that propagates header references, payment terms, and custom metadata from Sales Order to Customer Invoice.',
    codeSnippet: `class SaleOrder(models.Model):
    _inherit = "sale.order"

    def _prepare_invoice(self):
        vals = super()._prepare_invoice()
        vals["x_contract_ref"] = self.x_contract_ref
        return vals`,
    lessonId: 'o2c-backbone',
  },
  {
    id: 'edge-picking-svl',
    from: 'stock_picking',
    to: 'stock_valuation',
    flow: 'p2p',
    label: '_action_done() -> _set_value()',
    bridgeModule: 'stock_account',
    method: 'stock.move._action_done()',
    summary:
      'Validating stock moves updates stock.quant on-hand balances, computes move values in _set_value(), and calls _create_account_move().',
    codeSnippet: `class StockMove(models.Model):
    _inherit = "stock.move"

    def _action_done(self, cancel_backorder=False):
        moves = super()._action_done(cancel_backorder=cancel_backorder)
        moves._set_value()
        moves._create_account_move()
        return moves`,
    lessonId: 'p2p-valuation',
  },
  {
    id: 'edge-po-svl',
    from: 'purchase_order',
    to: 'stock_valuation',
    flow: 'p2p',
    label: '_create_picking()',
    bridgeModule: 'purchase_stock',
    method: 'purchase.order._create_picking()',
    summary:
      'Connects confirmed purchase order lines for type="consu" storable products into incoming warehouse receipts and move values.',
    codeSnippet: `# purchase_stock/models/purchase_order.py:392
if any(product.type == "consu" for product in order.order_line.product_id):
    moves = order.order_line._create_stock_moves()`,
    lessonId: 'p2p-valuation',
  },
  {
    id: 'edge-svl-account',
    from: 'stock_valuation',
    to: 'account_move',
    flow: 'p2p',
    label: '_create_account_move()',
    bridgeModule: 'stock_account',
    method: 'stock.move._create_account_move()',
    summary:
      'Posts automated Anglo-Saxon or Continental General Ledger entries whenever valued inventory enters or exits stock.',
    codeSnippet: `# Fired automatically in stock_account/models/stock_move.py:258
# Links move.account_move_id to the posted journal entry`,
    lessonId: 'p2p-valuation',
  },
  {
    id: 'edge-mrp-svl',
    from: 'mrp_production',
    to: 'stock_valuation',
    flow: 'p2p',
    label: 'Unified Produce & _cal_price()',
    bridgeModule: 'mrp_account',
    method: 'mrp.production.button_mark_done()',
    summary:
      'Consumes raw component layers under Odoo 20 default flexible consumption and computes finished goods unit cost.',
    codeSnippet: `# Odoo 20 defaults to flexible consumption on mrp.production
# Add explicit variance checks in button_mark_done() when strict BOM adherence is required`,
    lessonId: 'p2p-valuation',
  },
  {
    id: 'edge-move-account',
    from: 'account_move',
    to: 'account_account',
    flow: 'accounting',
    label: 'child_of parent_id',
    bridgeModule: 'account',
    method: 'account.move.line._read_group()',
    summary:
      'Odoo 20 replaces account.group rollups with direct child_of queries against account.account.parent_id using parent_path.',
    codeSnippet: `grouped = self.env["account.move.line"]._read_group(
    domain=[("account_id", "child_of", parent_acc.id), ("parent_state", "=", "posted")],
    aggregates=["balance:sum"],
)`,
    lessonId: 'accounting-v20',
  },
  {
    id: 'edge-pos-picking',
    from: 'pos_order',
    to: 'stock_valuation',
    flow: 'pos',
    label: '_create_order_picking() [Optional]',
    bridgeModule: 'pos_stock',
    method: 'pos.order._create_order_picking()',
    summary:
      'Optional Odoo 20 CE bridge: point_of_sale runs stock-free unless pos_stock is installed to trigger warehouse pickings and valuation.',
    codeSnippet: `# Keep warehouse hooks in a bridge module depending on ["point_of_sale", "pos_stock"]
class PosOrder(models.Model):
    _inherit = "pos.order"

    def _create_order_picking(self):
        return super()._create_order_picking()`,
    lessonId: 'service-planning-pos',
  },
  {
    id: 'edge-pos-invoice',
    from: 'pos_order',
    to: 'account_move',
    flow: 'pos',
    label: '_generate_pos_order_invoice()',
    bridgeModule: 'point_of_sale',
    method: 'pos.order._prepare_invoice_vals()',
    summary:
      'Generates multi-currency customer invoices from POS orders in Community Edition.',
    codeSnippet: `class PosOrder(models.Model):
    _inherit = "pos.order"

    def _prepare_invoice_vals(self):
        vals = super()._prepare_invoice_vals()
        return vals`,
    lessonId: 'service-planning-pos',
  },
];
