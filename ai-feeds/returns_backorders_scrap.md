# Odoo 20.0 CE Domain Dossier: Warehouse Returns, Backorders & Scrap Valuation

> **Business Scenario:** Warehouse teams process partial deliveries with automatic backorders, execute Odoo 20 simplified returns directly on pickings, and scrap damaged stock directly via stock.move.action_scrap().
> **Overlapping CE Addons:** `stock, stock_account, sale_stock`
> **Target Models:** `stock.picking, stock.move, stock.move.line, stock.scrap.reason.tag`

## 1. End-to-End Flow Hooks (Verified in `odoo-20.0-ref`)

### 1. Partial Delivery & Backorder Split (`stock.picking._create_backorder()`)
- **Business Action:** Validates 6 of 10 ordered units on a Delivery Order and confirms Backorder creation.
- **Business State:** Original picking marks 6 units 'done'; _create_backorder() splits remaining 4 units into a linked backorder picking.
- **Primary Source:** `addons/stock/models/stock_picking.py:1432` — `def _create_backorder(self, backorder_moves, from_manual_backorder)`
- **Bridge Hook:** `_create_backorder_picking()` at `addons/stock/models/stock_picking.py:1422`
- **Tables Touched:** `stock_picking, stock_move, stock_move_line`

### 2. Odoo 20 Simplified Return / Exchange (`stock.picking.action_return()`)
- **Business Action:** Clicks Return on a done picking (or Return All / Exchange) directly on stock.picking.
- **Business State:** action_return() calls _create_return(), cloning reverse moves linked via origin_returned_move_id without legacy popup wizard state.
- **Primary Source:** `addons/stock/models/stock_picking.py:842` — `def action_return(self)`
- **Bridge Hook:** `_create_return()` at `addons/stock/models/stock_picking.py:1009`
- **Tables Touched:** `stock_picking, stock_move, stock_quant`

### 3. Unified Scrap on stock.move (is_scrap) (`stock.move.action_scrap()`)
- **Business Action:** Scraps damaged inventory with a Stock Scrap Reason Tag.
- **Business State:** Odoo 20 CE replaces standalone stock.scrap with stock.move.action_scrap() -> _action_scrap() (is_scrap=True, scrap_reason_tag_ids).
- **Primary Source:** `addons/stock/models/stock_move.py:3009` — `def action_scrap(self)`
- **Bridge Hook:** `_action_scrap()` at `addons/stock/models/stock_move.py:2998`
- **Tables Touched:** `stock_move, stock_move_line, stock_quant, account_move`

## 2. Model Inheritance & Extension Points

### `stock.move` in `stock` (`addons/stock/models/stock_move.py:17` — `class StockMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `priority` (`Selection`) [compute='_compute_priority', store=True] *(L26)*
  - `date` (`Datetime`) [index=True] *(L29)*
  - `company_id` (`Many2one` -> `res.company`) [index=True] *(L36)*
  - `product_id` (`Many2one` -> `product.product`) [index=True, check_company=True] *(L40)*
  - `product_category_id` (`Many2one` -> `product.category`) *(L44)*
  - `never_product_template_attribute_value_ids` (`Many2many` -> `product.template.attribute.value`) *(L47)*
  - `description_picking` (`Text`) [compute='_compute_description_picking'] *(L53)*
  - `product_qty` (`Float`) [compute='_compute_product_qty', store=True] *(L55)*
  - `allowed_uom_ids` (`Many2many` -> `uom.uom`) [compute='_compute_allowed_uom_ids'] *(L67)*
  - `uom_id` (`Many2one` -> `uom.uom`) [compute='_compute_uom_id', store=True] *(L68)*
  - `product_tmpl_id` (`Many2one` -> `product.template`) *(L73)*
  - `location_id` (`Many2one` -> `stock.location`) [compute='_compute_location_id', store=True, index=True, check_company=True] *(L76)*
  - `location_dest_id` (`Many2one` -> `stock.location`) [compute='_compute_location_dest_id', store=True, index=True] *(L82)*
  - `forecasted_location_id` (`Many2one` -> `stock.location`) [store=True, index=True, check_company=True] *(L86)*
  - `partner_id` (`Many2one` -> `res.partner`) [compute='_compute_partner_id', store=True, index='btree_not_null'] *(L93)*
- **Key Lifecycle / Hook Methods:**
  - `def _action_done(self, cancel_backorder)` *(L2361)*
  - `def _create_backorder(self)` *(L2448)*
  - `def _action_scrap(self)` *(L2998)*
  - `def action_scrap(self)` *(L3009)*

### `stock.move.line` in `stock` (`addons/stock/models/stock_move_line.py:16` — `class StockMoveLine`)
- **Key Relational / Indexed / Computed Fields:**
  - `picking_id` (`Many2one` -> `stock.picking`) [index=True, check_company=True] *(L22)*
  - `batch_id` (`Many2one`) *(L27)*
  - `move_id` (`Many2one` -> `stock.move`) [index=True, check_company=True] *(L28)*
  - `company_id` (`Many2one` -> `res.company`) [index=True] *(L31)*
  - `product_id` (`Many2one` -> `product.product`) [index=True, check_company=True] *(L32)*
  - `allowed_uom_ids` (`Many2many` -> `uom.uom`) [compute='_compute_allowed_uom_ids'] *(L33)*
  - `uom_id` (`Many2one` -> `uom.uom`) [compute='_compute_uom_id', store=True] *(L34)*
  - `product_category_id` (`Many2one`) *(L38)*
  - `quantity` (`Float`) [compute='_compute_quantity', store=True] *(L39)*
  - `quantity_product_uom` (`Float`) [compute='_compute_quantity_product_uom', store=True] *(L42)*
  - `picked` (`Boolean`) [compute='_compute_picked', store=True] *(L45)*
  - `package_id` (`Many2one` -> `stock.package`) [check_company=True] *(L46)*
  - `lot_id` (`Many2one` -> `stock.lot`) [index=True, check_company=True] *(L50)*
  - `result_package_id` (`Many2one` -> `stock.package`) [index='btree_not_null', check_company=True] *(L54)*
  - `package_history_id` (`Many2one` -> `stock.package.history`) [index='btree_not_null'] *(L60)*
- **Key Lifecycle / Hook Methods:**
  - `def _action_done(self)` *(L594)* — This method is called during a move's `action_done`. It'll actually move a quant from

### `stock.picking` in `stock` (`addons/stock/models/stock_picking.py:17` — `class StockPicking`)
- **Key Relational / Indexed / Computed Fields:**
  - `name` (`Char`) [index='trigram'] *(L34)*
  - `origin` (`Char`) [index='trigram'] *(L37)*
  - `backorder_id` (`Many2one` -> `stock.picking`) [index='btree_not_null', check_company=True] *(L39)*
  - `backorder_ids` (`One2many` -> `stock.picking`) *(L44)*
  - `return_id` (`Many2one` -> `stock.picking`) [index='btree_not_null', check_company=True] *(L45)*
  - `return_ids` (`One2many` -> `stock.picking`) *(L47)*
  - `return_count` (`Integer`) [compute='_compute_return_count'] *(L48)*
  - `move_type` (`Selection`) [compute='_compute_move_type', store=True] *(L50)*
  - `state` (`Selection`) [compute='_compute_state', store=True, index=True] *(L54)*
  - `reference_ids` (`Many2many` -> `stock.reference`) *(L69)*
  - `scheduled_date` (`Datetime`) [compute='_compute_scheduled_date', store=True, index=True] *(L74)*
  - `date_deadline` (`Datetime`) [compute='_compute_date_deadline', store=True] *(L78)*
  - `has_deadline_issue` (`Boolean`) [compute='_compute_has_deadline_issue', store=True] *(L82)*
  - `delay_alert_date` (`Datetime`) [compute='_compute_delay_alert_date'] *(L86)*
  - `json_popover` (`Char`) [compute='_compute_json_popover'] *(L87)*
- **Key Lifecycle / Hook Methods:**
  - `def action_return(self)` *(L842)*
  - `def action_return_all(self)` *(L853)* — Set all the quantities in the return picking as the original picking's done quantities
  - `def _prepare_return_move_default_values(self, move_id)` *(L941)*
  - `def _prepare_return_picking_default_values(self)` *(L992)*
  - `def _create_return(self)` *(L1009)*
  - `def _action_done(self)` *(L1028)* — Call `_action_done` on the `stock.move` of the `stock.picking` in `self`.
  - `def _create_backorder_picking(self)` *(L1422)*
  - `def _create_backorder(self, backorder_moves, from_manual_backorder)` *(L1432)* — This method is called when the user chose to create a backorder. It will create a new
  - `def action_scrap(self)` *(L1750)*

### `stock.scrap.reason.tag` in `stock` (`addons/stock/models/stock_scrap_reason_tag.py:4` — `class StockScrapReasonTag`)

### `stock.move` in `stock_account` (`addons/stock_account/models/stock_move.py:20` — `class StockMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `cogs_aml_ids` (`Many2many` -> `account.move.line`) [compute='_compute_cogs_aml_ids'] *(L23)*
  - `company_currency_id` (`Many2one` -> `res.currency`) *(L31)*
  - `value_justification` (`Text`) [compute='_compute_value_justification'] *(L35)*
  - `value_computed_justification` (`Text`) [compute='_compute_value_justification'] *(L37)*
  - `value_manual` (`Monetary`) [compute='_compute_value_manual'] *(L40)*
  - `standard_price` (`Float`) [compute='_compute_standard_price'] *(L43)*
  - `is_in` (`Boolean`) [compute='_compute_is_in', store=True] *(L47)*
  - `is_out` (`Boolean`) [compute='_compute_is_out', store=True] *(L48)*
  - `is_dropship` (`Boolean`) [compute='_compute_is_dropship', store=True] *(L49)*
  - `is_valued` (`Boolean`) [compute='_compute_is_valued'] *(L50)*
  - `remaining_qty` (`Float`) [compute='_compute_remaining_qty'] *(L51)*
  - `remaining_value` (`Monetary`) [compute='_compute_remaining_value'] *(L53)*
  - `origin_company_id` (`Many2one` -> `res.company`) [compute='_compute_origin_company_id'] *(L57)*
  - `order_partner_id` (`Many2one` -> `res.partner`) [compute='_compute_order_partner_id'] *(L59)*
  - `analytic_account_line_ids` (`Many2many` -> `account.analytic.line`) *(L61)*
- **Key Lifecycle / Hook Methods:**
  - `def _action_done(self, cancel_backorder)` *(L247)*
  - `def _set_value(self, recompute_date, skip_check)` *(L430)* — Set the value of the move.

### `stock.move.line` in `stock_account` (`addons/stock_account/models/stock_move_line.py:4` — `class StockMoveLine`)

### `stock.picking` in `stock_account` (`addons/stock_account/models/stock_picking.py:7` — `class StockPicking`)
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_return_move_default_values(self, move_id)` *(L12)*

### `stock.move` in `sale_stock` (`addons/sale_stock/models/stock.py:15` — `class StockMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `sale_line_id` (`Many2one` -> `sale.order.line`) [index='btree_not_null'] *(L17)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_return_data(self)` *(L235)* — Get return line data for the portal return label flow.

### `stock.move.line` in `sale_stock` (`addons/sale_stock/models/stock.py:251` — `class StockMoveLine`)

### `stock.picking` in `sale_stock` (`addons/sale_stock/models/stock.py:267` — `class StockPicking`)
- **Key Relational / Indexed / Computed Fields:**
  - `sale_id` (`Many2one` -> `sale.order`) [compute='_compute_sale_id', store=True, index='btree_not_null'] *(L271)*
  - `return_reason_id` (`Many2one` -> `return.reason`) *(L273)*
- **Key Lifecycle / Hook Methods:**
  - `def _action_done(self)` *(L310)*
  - `def _create_return(self)` *(L357)*
  - `def _prepare_return_move_default_values(self, move_id)` *(L407)*
  - `def _prepare_return_picking_default_values(self)` *(L413)*

## 3. Unified `ir.access` Rules in Domain

| Addon | Rule ID | Model | Group | Operation | Domain |
| --- | --- | --- | --- | --- | --- |
| `stock` | `access_stock_picking_user` | `stock.picking` | `stock.group_stock_user` | `crud` | `` |
| `stock` | `stock_picking_rule` | `stock.picking` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `stock` | `access_stock_move_manager` | `stock.move` | `stock.group_stock_manager` | `crud` | `` |
| `stock` | `access_stock_move_user` | `stock.move` | `stock.group_stock_user` | `cru` | `` |
| `stock` | `stock_move_rule` | `stock.move` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `stock` | `access_stock_move_line_all` | `stock.move.line` | `base.group_user` | `crud` | `` |
| `stock` | `stock_move_line_rule` | `stock.move.line` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |
| `stock` | `access_stock_scrap_reason_tag_user` | `stock.scrap.reason.tag` | `stock.group_stock_user` | `cru` | `` |
| `stock` | `access_stock_scrap_reason_tag_manager` | `stock.scrap.reason.tag` | `stock.group_stock_manager` | `crud` | `` |
| `stock_account` | `access_stock_picking_invoicing_payments_readonly` | `stock.picking` | `account.group_account_readonly` | `r` | `` |
| `stock_account` | `access_stock_picking_invoicing_payments` | `stock.picking` | `account.group_account_invoice` | `cru` | `` |
| `stock_account` | `access_stock_move_invoicing_payments_readonly` | `stock.move` | `account.group_account_readonly` | `r` | `` |
| `stock_account` | `access_stock_move_invoicing_payments` | `stock.move` | `account.group_account_invoice` | `cru` | `` |
| `sale_stock` | `access_stock_picking_salesman` | `stock.picking` | `sales_team.group_sale_salesman` | `cru` | `` |
| `sale_stock` | `access_stock_picking_sales` | `stock.picking` | `sales_team.group_sale_manager` | `crud` | `` |
| `sale_stock` | `stock_picking_rule_portal` | `stock.picking` | `base.group_portal` | `r` | `['\|', ('partner_id', '=', user.partner_id.id), ('sale_id.partner_id', '=', user.partner_id.id)]` |
| `sale_stock` | `access_stock_move_salesman` | `stock.move` | `sales_team.group_sale_salesman` | `cru` | `` |
| `sale_stock` | `access_stock_move_manager` | `stock.move` | `sales_team.group_sale_manager` | `crud` | `` |

## 4. Reference CE Test Suites

- `addons/stock/tests/test_auto_waving.py`
- `addons/stock/tests/test_batch_picking.py`
- `addons/stock/tests/test_generate_serial_numbers.py`
- `addons/stock/tests/test_immediate.py`
- `addons/stock/tests/test_inventory.py`
- `addons/stock/tests/test_move.py`
- `addons/stock/tests/test_move2.py`
- `addons/stock/tests/test_move_lines.py`
- `addons/stock/tests/test_multicompany.py`
- `addons/stock/tests/test_old_rules.py`
- `addons/stock/tests/test_overview_graph.py`
- `addons/stock/tests/test_packing.py`
- `addons/stock/tests/test_packing_neg.py`
- `addons/stock/tests/test_picking_tours.py`
- `addons/stock/tests/test_proc_rule.py`
- `addons/stock/tests/test_product.py`
- `addons/stock/tests/test_quant.py`
- `addons/stock/tests/test_quant_inventory_mode.py`
- `addons/stock/tests/test_replenish.py`
- `addons/stock/tests/test_report.py`
- `addons/stock/tests/test_report_stock_quantity.py`
- `addons/stock/tests/test_report_tours.py`
- `addons/stock/tests/test_robustness.py`
- `addons/stock/tests/test_stock_flow.py`
- `addons/stock/tests/test_stock_location_search.py`
- `addons/stock/tests/test_stock_lot.py`
- `addons/stock/tests/test_stock_order_point.py`
- `addons/stock/tests/test_stock_return_picking.py`
- `addons/stock/tests/test_warehouse.py`
- `addons/stock/tests/test_wave_picking.py`
- `addons/stock_account/tests/test_account_move.py`
- `addons/stock_account/tests/test_anglo_saxon_valuation_reconciliation_common.py`
- `addons/stock_account/tests/test_lot_valuation.py`
- `addons/stock_account/tests/test_multicompany_lot_valuation.py`
- `addons/stock_account/tests/test_multicompany_valuation_cache.py`
- `addons/stock_account/tests/test_product_category.py`
- `addons/stock_account/tests/test_stockvaluation.py`
- `addons/stock_account/tests/test_stockvaluationlayer.py`
- `addons/sale_stock/tests/test_analytic_to_sale_stock.py`
- `addons/sale_stock/tests/test_anglo_saxon_valuation.py`
- `addons/sale_stock/tests/test_anglo_saxon_valuation_reconciliation.py`
- `addons/sale_stock/tests/test_anglosaxon_account.py`
- `addons/sale_stock/tests/test_create_perf.py`
- `addons/sale_stock/tests/test_packaging_tours.py`
- `addons/sale_stock/tests/test_return_order.py`
- `addons/sale_stock/tests/test_sale_order_dates.py`
- `addons/sale_stock/tests/test_sale_stock.py`
- `addons/sale_stock/tests/test_sale_stock_access_rights.py`
- `addons/sale_stock/tests/test_sale_stock_accrued_entries.py`
- `addons/sale_stock/tests/test_sale_stock_lead_time.py`
- `addons/sale_stock/tests/test_sale_stock_multi_warehouse.py`
- `addons/sale_stock/tests/test_sale_stock_multicompany.py`
- `addons/sale_stock/tests/test_sale_stock_report.py`
