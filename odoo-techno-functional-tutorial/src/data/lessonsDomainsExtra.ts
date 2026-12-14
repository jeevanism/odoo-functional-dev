import { Lesson } from '../types/curriculum';

export const EXTRA_DOMAIN_LESSONS: Lesson[] = [
  {
    id: 'json2-api-security',
    number: '16',
    pillar: 'production',
    pillarLabel: 'Production Essentials',
    title: 'JSON-2 External API & AI/MCP Security',
    subtitle:
      'Build external integrations on POST /json/2/<model>/<method> with Bearer API keys, strict signature validation, and ir.access-safe methods without .sudo().',
    apps: ['rpc', 'base', 'mail'],
    readMinutes: 13,
    businessTrigger: {
      scenario:
        'An external storefront and an internal MCP AI agent both need to query confirmed sales orders and mark rush orders in Odoo 20—without using legacy XML-RPC or bypassing ir.access security.',
      stakeholder: 'Integration Architect & Security Lead',
      constraint:
        'Must authenticate via Bearer API keys on /json/2/, respect @api.model vs recordset rules (no 422 crashes), and enforce unified ir.access without .sudo() privilege escalation.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Route Dispatch & Readonly Cursor Optimization',
        functionalAction: 'External client sends POST /json/2/sale.order/search_read with an API key.',
        functionalState: 'Read-only calls route cleanly to a read-only database cursor when @api.readonly is present on the method MRO.',
        technicalMethod: 'WebJson2Controller._web_json_2_rpc_readonly() (addons/rpc/controllers/json2.py:22)',
        technicalTables: ['res_users_apikeys', 'sale_order'],
        technicalSqlOrHook:
          'Json2Dispatcher (odoo/http/dispatcher.py:414) enforces application/json and Bearer auth (auth="bearer", bearer_scope="rpc", save_session=False).',
      },
      {
        stepNumber: 2,
        title: 'Strict Signature & @api.model Validation',
        functionalAction: 'Client calls /json/2/res.partner/search or invokes a custom record method.',
        functionalState: 'Odoo returns proper HTTP 404/422 errors immediately if kwargs mismatch or ids are passed to @api.model.',
        technicalMethod: 'WebJson2Controller.web_json_2_rpc() (addons/rpc/controllers/json2.py:57)',
        technicalTables: ['ir_model', 'res_partner'],
        technicalSqlOrHook:
          'inspect.signature(func).bind(records, **kwargs) rejects unknown params with HTTP 422; returned BaseModel recordsets serialize automatically to result.ids.',
      },
      {
        stepNumber: 3,
        title: 'ir.access-Safe Methods for External & MCP Tools',
        functionalAction: 'AI Agent or API user calls a custom action_flag_expedite() endpoint.',
        functionalState: 'Non-authorized users receive AccessError even when calling public RPC methods.',
        technicalMethod: 'self.check_access("write") + unified ir.access (never .sudo())',
        technicalTables: ['ir_access', 'sale_order', 'mail_message'],
        technicalSqlOrHook:
          'Never wrap externally callable methods in .sudo(). Let ir.access permission + global multi-company restrictions enforce tenant boundaries.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'json2_client',
          label: 'External Client / MCP Agent',
          model: 'Bearer API Key',
          table: 'res_users_apikeys',
          role: 'Authenticates via Authorization: Bearer <token>',
          keyFields: ['scope (rpc)', 'user_id', 'expiration_date'],
        },
        {
          id: 'json2_ctrl',
          label: 'WebJson2Controller',
          model: 'addons/rpc/controllers/json2.py',
          table: 'ir_http',
          role: 'Validates model, method, ids, and inspect.signature()',
          keyFields: ['__model__', '__method__', 'ids', 'context'],
        },
        {
          id: 'ir_access_guard',
          label: 'Unified ir.access Guard',
          model: 'ir.access',
          table: 'ir_access',
          role: 'Enforces operation codes (r/cru/crud) and company_ids domain',
          keyFields: ['model_id', 'group_id', 'operation', 'domain'],
        },
      ],
      edges: [
        {
          from: 'json2_client',
          to: 'json2_ctrl',
          label: 'POST /json/2/<model>/<method>',
          bridgeModule: 'rpc',
          hookMethod: 'WebJson2Controller.web_json_2_rpc()',
          explanation:
            'Replaces deprecated XML-RPC/JSON-RPC and removed /xmlrpc/2/db endpoint.',
        },
        {
          from: 'json2_ctrl',
          to: 'ir_access_guard',
          label: 'User-Scoped Execution',
          bridgeModule: 'base',
          hookMethod: 'Model.check_access("write")',
          explanation:
            'Executes under the Bearer token owner so ir.access rules and multi-company restrictions apply automatically.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Legacy XML-RPC & Unsafe .sudo() Endpoint',
      naiveFile: 'models/unsafe_rpc_helper.py',
      naiveLanguage: 'python',
      naiveCode: `import xmlrpc.client

# Pitfall 1: Legacy XML-RPC (db service removed in Odoo 20)
common = xmlrpc.client.ServerProxy(f"{URL}/xmlrpc/2/common")
uid = common.authenticate(DB, USER, PASSWORD, {})

# Pitfall 2: Escalating privileges inside an RPC-callable model method
class SaleOrder(models.Model):
    _inherit = "sale.order"

    def action_api_expedite(self, reason):
        # DANGEROUS: Any user with Bearer token can bypass ir.access!
        self.sudo().write({"x_priority": "vip", "note": reason})`,
      naivePitfalls: [
        'xmlrpc.client /xmlrpc/2/db fails completely in Odoo 20 and common/object are deprecated.',
        'Calling self.sudo() inside an RPC-exposed method lets low-privilege integration keys mutate records across companies.',
        'Passing "ids": [1] to @api.model methods on /json/2/ triggers HTTP 422 UnprocessableEntity.',
      ],
      engineeredTitle: 'Odoo 20 CE JSON-2 Client & ir.access-Safe Method',
      engineeredFile: 'models/safe_json2_method.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import _, models
from odoo.exceptions import UserError


class SaleOrder(models.Model):
    _inherit = "sale.order"

    def action_api_expedite(self, reason: str):
        """Called via POST /json/2/sale.order/action_api_expedite with ids + reason."""
        self.ensure_one()
        # Enforce caller's unified ir.access write rights & global restrictions
        self.check_access("write")
        clean_reason = (reason or "").strip()[:200]
        if not clean_reason:
            raise UserError(_("Expedite reason is required."))
        self.write({"x_delivery_priority_code": "RUSH"})
        self.message_post(body=_("Expedited via JSON-2: %s", clean_reason))
        return {"id": self.id, "priority": self.x_delivery_priority_code}`,
      engineeredWins: [
        'Respects unified ir.access and company_ids isolation with zero .sudo() privilege escalation.',
        'Clean typed signature aligns with WebJson2Controller inspect.signature() validation.',
        'Works natively with Bearer API keys and returns structured JSON.',
      ],
    },
    sandbox: {
      prompt:
        'An integration sends POST /json/2/res.partner/search with body {"ids": [1, 2], "domain": [["is_company", "=", true]]}. What does Odoo 20 return?',
      options: [
        {
          id: 'opt-a',
          label: 'HTTP 422 UnprocessableEntity ("cannot call res.partner.search with ids")',
          codePreview: 'if hasattr(func, "_api_model") and ids:\n    raise UnprocessableEntity(...)',
          isCorrect: true,
          feedback:
            'Correct. In addons/rpc/controllers/json2.py:75, @api.model methods explicitly reject non-empty ids with HTTP 422.',
        },
        {
          id: 'opt-b',
          label: 'HTTP 200 OK filtering only partner IDs 1 and 2',
          codePreview: '{"result": [1, 2]}',
          isCorrect: false,
          feedback:
            'Incorrect. search() is @api.model, so passing ids is rejected before execution.',
        },
        {
          id: 'opt-c',
          label: 'HTTP 200 with an embedded JSON-RPC error dictionary',
          codePreview: '{"jsonrpc": "2.0", "error": {...}}',
          isCorrect: false,
          feedback:
            'Incorrect. That was legacy /jsonrpc behavior. JSON-2 returns real HTTP status codes (404, 422, 500).',
        },
      ],
      verificationTitle: 'JSON-2 Endpoint HttpCase Test',
      verificationFile: 'tests/test_json2_api.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import HttpCase, tagged


@tagged("post_install", "-at_install")
class TestJson2Expedite(HttpCase):
    def test_json2_rejects_ids_on_api_model(self):
        key = self.env["res.users.apikeys"]._generate("rpc", "CI Test", None)
        res = self.url_open(
            "/json/2/res.partner/search",
            data='{"ids": [1], "domain": []}',
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
        )
        self.assertEqual(res.status_code, 422)`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_json2_api --test-tags /custom_json2_api --stop-after-init',
      companionPath: 'odoo20-engineering-examples/addons/custom_json2_api',
    },
    prChallenge: {
      title: 'JSON-2 Integration & MCP Method Review',
      scenario: 'Review this external API helper and Python client for Odoo 20 CE security and JSON-2 correctness.',
      lines: [
        { lineNumber: 1, code: '# Client request to POST /json/2/res.partner/search_read', kind: 'context' },
        {
          lineNumber: 2,
          code: 'payload = {"ids": [10], "domain": [["active", "=", True]], "limit": 5}',
          kind: 'add',
          bug: {
            title: 'Passing ids to @api.model Method Triggers HTTP 422',
            impact: 'search_read() is @api.model; WebJson2Controller raises UnprocessableEntity when ids is non-empty.',
            fix: 'Omit "ids" on @api.model endpoints like search, search_read, or create.',
          },
        },
        { lineNumber: 3, code: 'def action_mcp_update_note(self, note):', kind: 'context' },
        {
          lineNumber: 4,
          code: '    self.sudo().write({"internal_note": note})',
          kind: 'add',
          bug: {
            title: 'Privilege Escalation via .sudo() in External/MCP Method',
            impact: 'Bypasses unified ir.access permissions and multi-company restrictions for the calling Bearer token.',
            fix: 'Call self.check_access("write") and execute self.write(...) without .sudo().',
          },
        },
        {
          lineNumber: 5,
          code: '    return self  # expects JSON serialization',
          kind: 'add',
        },
      ],
    },
    keyTakeaways: [
      'JSON-2 (POST /json/2/<model>/<method>) uses Bearer API keys, proper HTTP status codes, and strict inspect.signature() parameter binding.',
      'Never pass non-empty ids to @api.model methods on /json/2/.',
      'Keep RPC and AI/MCP methods bounded by unified ir.access—never bypass security with .sudo().',
    ],
  },
  {
    id: 'high-sku-catalog',
    number: '17',
    pillar: 'pillar-1',
    pillarLabel: 'Business Domain 4 · Catalog & Pricing',
    title: 'High-SKU Catalogs, Pricelists & Search Performance',
    subtitle:
      'Keep 50,000+ SKU product dropdowns and pricelists sub-second using index="trigram", index="btree_not_null", and _compute_price_rule_multi().',
    apps: ['product', 'sale'],
    readMinutes: 13,
    showOrmSimulator: true,
    businessTrigger: {
      scenario:
        'A wholesale distributor with 65,000 SKUs reports 4-second freezes whenever sales reps search products by partial name or load multi-line quotations with tiered customer pricelists.',
      stakeholder: 'E-Commerce & Sales Operations Lead',
      constraint:
        'Search must stay under 100ms on PostgreSQL, sparse optional codes must not bloat B-tree indexes, and custom pricelist lookups must batch cleanly.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Substring Search via Trigram Indexes',
        functionalAction: 'Sales rep types "steel bolt" inside the Product Many2one field on a Sales Order line.',
        functionalState: 'Matching products appear immediately despite 65,000+ catalog rows.',
        technicalMethod: 'product.template._search_display_name() (addons/product/models/product_template.py:975)',
        technicalTables: ['product_template', 'product_product'],
        technicalSqlOrHook:
          'addons/product/models/product_template.py:65 sets index="trigram" on name so PostgreSQL uses pg_trgm for ilike "%term%" substring matching.',
      },
      {
        stepNumber: 2,
        title: 'Sparse Optional Identifiers with btree_not_null',
        functionalAction: 'Warehouse or POS scans a barcode or SKU reference (default_code).',
        functionalState: 'Exact barcode/SKU lookups stay instant while products without barcodes consume zero index space.',
        technicalMethod: 'index="btree_not_null" on barcode & default_code',
        technicalTables: ['product_product', 'product_template'],
        technicalSqlOrHook:
          'addons/product/models/product_product.py:65 & product_template.py:106 use index="btree_not_null" (partial WHERE col IS NOT NULL index).',
      },
      {
        stepNumber: 3,
        title: 'Batch Pricelist Rule Computation',
        functionalAction: 'Order imports 200 lines and computes customer tier prices across categories and min quantities.',
        functionalState: 'All 200 lines resolve unit prices in one batched pass instead of 200 separate rule queries.',
        technicalMethod: 'product.pricelist._compute_price_rule_multi() (addons/product/models/product_pricelist.py:360)',
        technicalTables: ['product_pricelist_item', 'sale_order_line'],
        technicalSqlOrHook:
          'Use _compute_price_rule_multi() or _compute_price_rule() across recordsets rather than calling _get_product_price() inside a Python for loop.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'prod_tmpl',
          label: 'Product Template',
          model: 'product.template',
          table: 'product_template',
          role: 'Shared catalog metadata with index="trigram" on name',
          keyFields: ['name (trigram)', 'default_code (btree_not_null)', 'categ_id', 'list_price'],
        },
        {
          id: 'prod_var',
          label: 'Product Variant',
          model: 'product.product',
          table: 'product_product',
          role: 'SKU variant with sparse barcode index (btree_not_null)',
          keyFields: ['product_tmpl_id', 'barcode (btree_not_null)', 'default_code'],
        },
        {
          id: 'pricelist',
          label: 'Pricelist Engine',
          model: 'product.pricelist',
          table: 'product_pricelist_item',
          role: 'Batch-evaluates price rules across product, variant, and category tiers',
          keyFields: ['item_ids', 'currency_id', 'company_id'],
        },
      ],
      edges: [
        {
          from: 'prod_tmpl',
          to: 'prod_var',
          label: '_search_display_name()',
          bridgeModule: 'product',
          hookMethod: 'product.template._search_display_name()',
          explanation:
            'Resolves substring searches cleanly via PostgreSQL trigram and partial B-tree indexes.',
        },
        {
          from: 'prod_var',
          to: 'pricelist',
          label: '_compute_price_rule_multi()',
          bridgeModule: 'product / sale',
          hookMethod: 'product.pricelist._compute_price_rule_multi()',
          explanation:
            'Computes prices for whole product recordsets in a single batched pass.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Unindexed Substring Field & Per-Line Pricelist Loop',
      naiveFile: 'models/slow_catalog.py',
      naiveLanguage: 'python',
      naiveCode: `class ProductTemplate(models.Model):
    _inherit = "product.template"

    # Pitfall 1: Regular index=True B-tree does NOT speed up ilike "%part%"
    x_manufacturer_sku = fields.Char(index=True)

class SaleOrder(models.Model):
    _inherit = "sale.order"

    def _reprice_lines_naive(self):
        for line in self.order_line:
            # Pitfall 2: Calls _get_product_price() per line (N+1 queries!)
            line.price_unit = self.pricelist_id._get_product_price(
                line.product_id, line.product_uom_qty
            )`,
      naivePitfalls: [
        'Standard B-tree indexes cannot accelerate leading-wildcard ILIKE queries (%keyword%).',
        'Indexing a mostly-empty optional code field with plain index=True indexes thousands of NULLs.',
        'Calling _get_product_price() inside a loop triggers repeated product.pricelist.item searches per line.',
      ],
      engineeredTitle: 'Odoo 20 CE Trigram + Partial Index + Batch Pricelist',
      engineeredFile: 'models/fast_catalog_v20.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import fields, models


class ProductTemplate(models.Model):
    _inherit = "product.template"

    # Accelerates ilike '%term%' on 50k+ rows via PostgreSQL pg_trgm
    x_manufacturer_sku = fields.Char(index="trigram")
    # Indexes only populated rows (zero bloat for NULL values)
    x_oem_code = fields.Char(index="btree_not_null")


class SaleOrder(models.Model):
    _inherit = "sale.order"

    def _reprice_lines_batched(self):
        for order in self.filtered("order_line"):
            products = order.order_line.product_id
            prices = order.pricelist_id._compute_price_rule(
                products, 1.0, currency=order.currency_id, uom=False, date=order.date_order
            )
            for line in order.order_line:
                price, _rule_id = prices.get(line.product_id.id, (line.price_unit, False))
                line.price_unit = price`,
      engineeredWins: [
        'index="trigram" turns multi-second %substring% scans into fast pg_trgm index lookups.',
        'index="btree_not_null" keeps sparse optional code indexes compact.',
        '_compute_price_rule() evaluates all products on the order in a single batched pass.',
      ],
    },
    sandbox: {
      prompt:
        'You add an optional x_supplier_part_no Char field searched frequently with ("x_supplier_part_no", "ilike", term) across 80,000 products. Which Odoo 20 index setting fits best?',
      options: [
        {
          id: 'opt-a',
          label: 'index="trigram"',
          codePreview: 'x_supplier_part_no = fields.Char(index="trigram")',
          isCorrect: true,
          feedback:
            'Correct. PostgreSQL pg_trgm trigram indexes accelerate arbitrary substring ILIKE queries—exactly what Odoo 20 uses on product.template.name.',
        },
        {
          id: 'opt-b',
          label: 'index=True (standard B-tree)',
          codePreview: 'x_supplier_part_no = fields.Char(index=True)',
          isCorrect: false,
          feedback:
            'Incorrect. Standard B-tree indexes only help prefix matches (= or like "abc%"), not leading-wildcard ilike "%abc%".',
        },
        {
          id: 'opt-c',
          label: 'store=False computed field without index',
          codePreview: 'x_supplier_part_no = fields.Char(compute="_compute_part")',
          isCorrect: false,
          feedback:
            'Incorrect. Non-stored computed fields cannot be searched in SQL unless a custom search method maps back to indexed columns.',
        },
      ],
      verificationTitle: 'Catalog Index Metadata Test',
      verificationFile: 'tests/test_high_sku_catalog.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestHighSkuCatalog(TransactionCase):
    def test_core_catalog_indexes(self):
        tmpl = self.env["product.template"]
        self.assertEqual(tmpl._fields["name"].index, "trigram")
        self.assertEqual(tmpl._fields["default_code"].index, "btree_not_null")`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_fast_catalog --test-tags /custom_fast_catalog --stop-after-init',
      companionPath: 'odoo20-engineering-examples/addons/custom_fast_catalog',
    },
    prChallenge: {
      title: 'High-SKU Search & Pricelist PR Review',
      scenario: 'A developer added a custom SKU catalog search and bulk pricelist sync. Click the performance bugs.',
      lines: [
        { lineNumber: 1, code: 'x_alt_name = fields.Char(index=True)  # queried via ilike "%term%"', kind: 'add',
          bug: {
            title: 'Standard B-Tree Index Does Not Optimize Substring ILIKE',
            impact: 'Sequential scan runs over all 50,000+ rows on every user keystroke in the Many2one dropdown.',
            fix: 'Use index="trigram" for substring ilike fields (or index="btree_not_null" for exact/prefix sparse codes).',
          },
        },
        { lineNumber: 2, code: 'for line in order.order_line:', kind: 'add' },
        {
          lineNumber: 3,
          code: '    price = order.pricelist_id._get_product_price(line.product_id, line.product_uom_qty)',
          kind: 'add',
          bug: {
            title: 'Per-Line Pricelist Evaluation Inside Loop',
            impact: 'Fires repeated pricelist rule searches per order line instead of batching across products.',
            fix: 'Batch with order.pricelist_id._compute_price_rule(order.order_line.product_id, ...).',
          },
        },
      ],
    },
    keyTakeaways: [
      'Use index="trigram" for substring ilike fields and index="btree_not_null" for sparse optional codes (verified in product_template.py).',
      'Evaluate store=True carefully: stored fields enable SQL indexing/grouping at the cost of write-time recomputation.',
      'Batch pricelist lookups with _compute_price_rule() / _compute_price_rule_multi().',
    ],
  },
  {
    id: 'returns-backorders-scrap',
    number: '18',
    pillar: 'pillar-1',
    pillarLabel: 'Business Domain 5 · Returns & Scrap',
    title: 'Warehouse Returns, Backorders & Scrap Valuation',
    subtitle:
      'Master Odoo 20 simplified returns (stock.picking.action_return()), partial backorder splits, and unified stock.move scrap (is_scrap).',
    apps: ['stock', 'stock_account', 'sale_stock'],
    readMinutes: 13,
    businessTrigger: {
      scenario:
        'A warehouse ships 6 of 10 ordered items (creating a backorder), processes customer returns with custom inspection tags, and scraps damaged units while keeping automated stock valuation balanced.',
      stakeholder: 'Warehouse Manager & Inventory Accountant',
      constraint:
        'Must use Odoo 20 CE native action_return() / _create_return() and stock.move.action_scrap() (is_scrap=True)—zero legacy stock.scrap or return wizard hacks.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Partial Delivery & Backorder Split',
        functionalAction: 'Picker delivers 6 of 10 ordered units and confirms Backorder creation.',
        functionalState: 'Original picking completes with 6 units; a new linked backorder picking holds the remaining 4 units.',
        technicalMethod: 'stock.picking._create_backorder() -> _create_backorder_picking() (addons/stock/models/stock_picking.py:1432)',
        technicalTables: ['stock_picking', 'stock_move', 'stock_move_line'],
        technicalSqlOrHook:
          'Only delivered moves call _action_done() and _set_value(); remaining unpicked demand moves to the backorder picking.',
      },
      {
        stepNumber: 2,
        title: 'Odoo 20 Simplified Return & Exchange',
        functionalAction: 'Clerk clicks Return on a completed picking and clicks Return All or Exchange.',
        functionalState: 'Reverse picking and moves are generated immediately without legacy popup wizard transient rows.',
        technicalMethod: 'stock.picking.action_return() -> _create_return() (addons/stock/models/stock_picking.py:842, 1009)',
        technicalTables: ['stock_picking', 'stock_move', 'stock_quant'],
        technicalSqlOrHook:
          'Extend _prepare_return_picking_default_values() or _prepare_return_move_default_values() on stock.picking instead of legacy stock.return.picking.',
      },
      {
        stepNumber: 3,
        title: 'Unified Scrap Directly on stock.move (is_scrap)',
        functionalAction: 'Inspector scraps damaged stock and tags a Stock Scrap Reason.',
        functionalState: 'Move is flagged is_scrap=True with scrap_reason_tag_ids and hidden from regular picking move_ids.',
        technicalMethod: 'stock.move.action_scrap() -> _action_scrap() (addons/stock/models/stock_move.py:3009, 2998)',
        technicalTables: ['stock_move', 'stock_scrap_reason_tag', 'stock_quant', 'account_move'],
        technicalSqlOrHook:
          'Odoo 20 CE replaces standalone stock.scrap with stock.move (is_scrap=True). _action_scrap() validates _action_done() and triggers should_replenish_scrapped if enabled.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'orig_picking',
          label: 'Done / Partial Picking',
          model: 'stock.picking',
          table: 'stock_picking',
          role: 'Splits backorders (_create_backorder) and spawns returns (_create_return)',
          keyFields: ['backorder_id', 'return_id', 'move_ids (is_scrap=False)'],
        },
        {
          id: 'scrap_move',
          label: 'Scrapped Stock Move',
          model: 'stock.move (is_scrap=True)',
          table: 'stock_move',
          role: 'Replaces legacy stock.scrap in Odoo 20 CE',
          keyFields: ['is_scrap', 'scrap_reason_tag_ids', 'should_replenish_scrapped', 'value'],
        },
        {
          id: 'scrap_tags',
          label: 'Scrap Reason Tags',
          model: 'stock.scrap.reason.tag',
          table: 'stock_scrap_reason_tag',
          role: 'Categorizes scrap causes for quality reporting',
          keyFields: ['name', 'sequence', 'color'],
        },
      ],
      edges: [
        {
          from: 'orig_picking',
          to: 'scrap_move',
          label: 'action_return() / action_scrap()',
          bridgeModule: 'stock',
          hookMethod: 'stock.move._action_scrap()',
          explanation:
            'Handles returns directly on stock.picking and scraps directly on stock.move with is_scrap=True.',
        },
        {
          from: 'scrap_move',
          to: 'scrap_tags',
          label: 'scrap_reason_tag_ids',
          bridgeModule: 'stock / stock_account',
          hookMethod: 'stock.move._action_done() -> _create_account_move()',
          explanation:
            'Links scrap tags for reporting while _action_done() posts the inventory write-off journal entry.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Legacy stock.scrap & stock.return.picking Wizard',
      naiveFile: 'models/legacy_scrap_return.py',
      naiveLanguage: 'python',
      naiveCode: `# Pitfall 1: Standalone stock.scrap model does not exist in Odoo 20 CE!
scrap = self.env["stock.scrap"].create({
    "product_id": product.id,
    "scrap_qty": 2.0,
})

# Pitfall 2: Extending removed/legacy return wizard flow
class ReturnWizard(models.TransientModel):
    _inherit = "stock.return.picking"`,
      naivePitfalls: [
        'self.env["stock.scrap"] raises KeyError in Odoo 20 CE—scrap lives directly on stock.move (is_scrap=True).',
        'Customizing legacy stock.return.picking misses stock.picking.action_return() / _create_return().',
      ],
      engineeredTitle: 'Odoo 20 CE Unified Scrap & Return Hook',
      engineeredFile: 'models/returns_scrap_v20.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import fields, models


class StockPicking(models.Model):
    _inherit = "stock.picking"

    x_return_inspection_code = fields.Char(string="Return Inspection Code")

    def _prepare_return_picking_default_values(self):
        vals = super()._prepare_return_picking_default_values()
        if self.x_return_inspection_code:
            vals["x_return_inspection_code"] = self.x_return_inspection_code
        return vals


# Querying scrap history in Odoo 20 CE uses stock.move with is_scrap=True
def get_scrapped_qty_by_reason(env, company_id):
    return env["stock.move"]._read_group(
        domain=[("is_scrap", "=", True), ("state", "=", "done"), ("company_id", "=", company_id)],
        groupby=["scrap_reason_tag_ids"],
        aggregates=["quantity:sum", "value:sum"],
    )`,
      engineeredWins: [
        'Hooks directly into stock.picking._prepare_return_picking_default_values() on Odoo 20 simplified returns.',
        'Aggregates scrap quantities and valuation losses via _read_group() on stock.move (is_scrap=True).',
      ],
    },
    sandbox: {
      prompt:
        'How does Odoo 20.0 CE model inventory scrap and aggregate scrap costs per reason?',
      options: [
        {
          id: 'opt-a',
          label: 'On stock.move with is_scrap=True, scrap_reason_tag_ids, and stock.move.action_scrap()',
          codePreview: 'env["stock.move"]._read_group([("is_scrap", "=", True)], ["scrap_reason_tag_ids"], ["value:sum"])',
          isCorrect: true,
          feedback:
            'Correct. In addons/stock/models/stock_move.py:139 & 3009, scrap is unified directly onto stock.move with stock.scrap.reason.tag.',
        },
        {
          id: 'opt-b',
          label: 'On standalone stock.scrap records linked to stock.valuation.layer',
          codePreview: 'env["stock.scrap"].search(...)',
          isCorrect: false,
          feedback:
            'Incorrect. Both stock.scrap and stock.valuation.layer were replaced in Odoo 20 CE.',
        },
        {
          id: 'opt-c',
          label: 'By subtracting stock.quant.quantity directly in SQL',
          codePreview: 'cr.execute("UPDATE stock_quant SET quantity = ...")',
          isCorrect: false,
          feedback:
            'Incorrect. Direct quant updates skip stock.move and break valuation accounting.',
        },
      ],
      verificationTitle: 'Returns & Unified Scrap Test',
      verificationFile: 'tests/test_returns_scrap_v20.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestReturnsScrapV20(TransactionCase):
    def test_v20_scrap_and_return_fields(self):
        self.assertIn("is_scrap", self.env["stock.move"]._fields)
        self.assertIn("scrap_reason_tag_ids", self.env["stock.move"]._fields)
        self.assertTrue(hasattr(self.env["stock.picking"], "_create_return"))`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_returns_scrap_v20 --test-tags /custom_returns_scrap_v20 --stop-after-init',
      companionPath: 'odoo20-engineering-examples/addons/custom_returns_scrap_v20',
    },
    prChallenge: {
      title: 'Returns & Scrap Reporting PR Review',
      scenario: 'Review this Odoo 20 warehouse returns & scrap report before deploying. Click the buggy lines.',
      lines: [
        { lineNumber: 1, code: 'def _get_scrap_losses(self):', kind: 'context' },
        {
          lineNumber: 2,
          code: '    scraps = self.env["stock.scrap"].search([("state", "=", "done")])',
          kind: 'add',
          bug: {
            title: 'Removed Model: stock.scrap Does Not Exist in Odoo 20 CE',
            impact: 'Raises KeyError: "stock.scrap". Odoo 20 unifies scrap directly on stock.move with is_scrap=True.',
            fix: 'Query self.env["stock.move"] with ("is_scrap", "=", True) and ("state", "=", "done").',
          },
        },
        {
          lineNumber: 3,
          code: '    # Also inspect picking.move_ids for scrap moves',
          kind: 'context',
        },
        {
          lineNumber: 4,
          code: '    return picking.move_ids.filtered("is_scrap")',
          kind: 'add',
          bug: {
            title: 'picking.move_ids Filters Out Scrapped Moves by Domain',
            impact: 'In stock_picking.py:96, picking.move_ids has domain=[("is_scrap", "=", False)], so .filtered("is_scrap") always returns empty!',
            fix: 'Search stock.move directly with [("picking_id", "=", picking.id), ("is_scrap", "=", True)].',
          },
        },
      ],
    },
    keyTakeaways: [
      'Odoo 20 CE handles returns directly on stock.picking (action_return / _create_return) without legacy popup wizard state.',
      'Standalone stock.scrap is replaced by stock.move (is_scrap=True, action_scrap(), scrap_reason_tag_ids).',
      'Remember stock.picking.move_ids has domain=[("is_scrap", "=", False)]; query stock.move directly when inspecting scrap moves.',
    ],
  },
];
