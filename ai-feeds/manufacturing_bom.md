# Odoo 20.0 CE Domain Dossier: Manufacturing & Sub-Assembly BoMs

> **Business Scenario:** A factory confirms Manufacturing Orders from Bills of Materials, reserves raw components from stock, handles flexible consumption during production, and computes finished-goods unit cost.
> **Overlapping CE Addons:** `mrp, mrp_account, stock, purchase`
> **Target Models:** `mrp.production, mrp.bom, mrp.bom.line, mrp.workorder, stock.move, stock.rule`

## 1. End-to-End Flow Hooks (Verified in `odoo-20.0-ref`)

### 1. Confirm Manufacturing Order (`mrp.production.action_confirm()`)
- **Business Action:** Confirms a Manufacturing Order (mrp.production) linked to a Bill of Materials (mrp.bom).
- **Business State:** Generates raw component demand moves (move_raw_ids) and finished product receipt moves (move_finished_ids).
- **Primary Source:** `addons/mrp/models/mrp_production.py:1765` — `def action_confirm(self)`
- **Bridge Hook:** `_get_moves_raw_values()` at `addons/mrp/models/mrp_production.py:1453`
- **Tables Touched:** `mrp_production, stock_move, stock_quant`

### 2. Consume Components & Mark Done (`mrp.production.button_mark_done()`)
- **Business Action:** Records produced quantity and validates component consumption via Odoo 20's unified Produce flow.
- **Business State:** Consumes raw components, validates finished stock moves, and checks _get_consumption_issues() if BoM tolerances are enforced.
- **Primary Source:** `addons/mrp/models/mrp_production.py:2403` — `def button_mark_done(self)`
- **Bridge Hook:** `_get_consumption_issues()` at `addons/mrp/models/mrp_production.py:1897`
- **Tables Touched:** `mrp_production, stock_move, stock_move_line, stock_quant`

### 3. Compute Finished Cost & Post Accounting (`mrp.production._cal_price()`)
- **Business Action:** Calculates finished-goods unit cost from consumed components and workcenter/labor costs.
- **Business State:** Updates finished stock.move value and posts automated inventory valuation entries.
- **Primary Source:** `addons/mrp_account/models/mrp_production.py:91` — `def _cal_price(self, consumed_moves)`
- **Bridge Hook:** `_post_inventory()` at `addons/mrp_account/models/mrp_production.py:174`
- **Tables Touched:** `stock_move, account_move, account_move_line`

## 2. Model Inheritance & Extension Points

### `mrp.bom` in `mrp` (`addons/mrp/models/mrp_bom.py:13` — `class MrpBom`)
- **Key Relational / Indexed / Computed Fields:**
  - `product_tmpl_id` (`Many2one` -> `product.template`) [index=True, check_company=True] *(L32)*
  - `product_id` (`Many2one` -> `product.product`) [index=True, check_company=True] *(L36)*
  - `bom_line_ids` (`One2many` -> `mrp.bom.line`) *(L41)*
  - `byproduct_ids` (`One2many` -> `mrp.bom.byproduct`) *(L42)*
  - `uom_id` (`Many2one` -> `uom.uom`) *(L47)*
  - `operation_ids` (`One2many` -> `mrp.routing.workcenter`) *(L52)*
  - `operation_count` (`Integer`) [compute='_compute_operation_count'] *(L53)*
  - `component_count` (`Integer`) [compute='_compute_component_count'] *(L54)*
  - `subassembly_count` (`Integer`) [compute='_compute_subassembly_count'] *(L55)*
  - `show_copy_operations_button` (`Boolean`) [compute='_compute_show_copy_operations_button'] *(L56)*
  - `picking_type_id` (`Many2one` -> `stock.picking.type`) [check_company=True] *(L63)*
  - `company_id` (`Many2one` -> `res.company`) [index=True] *(L70)*
  - `possible_product_template_attribute_value_ids` (`Many2many` -> `product.template.attribute.value`) [compute='_compute_possible_product_template_attribute_value_ids'] *(L73)*
  - `show_set_bom_button` (`Boolean`) [compute='_compute_show_set_bom_button'] *(L85)*
  - `json_popover` (`Char`) [compute='_compute_json_popover'] *(L88)*

### `mrp.bom.line` in `mrp` (`addons/mrp/models/mrp_bom.py:674` — `class MrpBomLine`)
- **Key Relational / Indexed / Computed Fields:**
  - `product_id` (`Many2one` -> `product.product`) [index=True, check_company=True] *(L685)*
  - `product_tmpl_id` (`Many2one` -> `product.template`) [store=True, index=True] *(L686)*
  - `company_id` (`Many2one`) [store=True, index=True] *(L687)*
  - `uom_id` (`Many2one` -> `uom.uom`) *(L692)*
  - `bom_id` (`Many2one` -> `mrp.bom`) [index=True] *(L698)*
  - `parent_product_tmpl_id` (`Many2one` -> `product.template`) *(L701)*
  - `possible_bom_product_template_attribute_value_ids` (`Many2many`) *(L702)*
  - `bom_product_template_attribute_value_ids` (`Many2many` -> `product.template.attribute.value`) *(L703)*
  - `allowed_operation_ids` (`One2many` -> `mrp.routing.workcenter`) *(L707)*
  - `operation_id` (`Many2one` -> `mrp.routing.workcenter`) [check_company=True] *(L708)*
  - `child_bom_id` (`Many2one` -> `mrp.bom`) [compute='_compute_child_bom_id'] *(L712)*
  - `child_line_ids` (`One2many` -> `mrp.bom.line`) [compute='_compute_child_line_ids'] *(L714)*
  - `bom_product_tmpl_id` (`Many2one`) *(L720)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_bom_done_values(self, quantity, product, original_quantity, boms_done)` *(L840)*
  - `def _prepare_line_done_values(self, quantity, product, original_quantity, parent_line, boms_done)` *(L843)*

### `mrp.production` in `mrp` (`addons/mrp/models/mrp_production.py:38` — `class MrpProduction`)
- **Key Relational / Indexed / Computed Fields:**
  - `product_id` (`Many2one` -> `product.product`) [compute='_compute_product_id', store=True, index=True, check_company=True] *(L90)*
  - `product_name` (`Char`) [compute='_compute_product_name'] *(L95)*
  - `production_group_id` (`Many2one` -> `mrp.production.group`) [index=True] *(L98)*
  - `product_variant_attributes` (`Many2many` -> `product.template.attribute.value`) *(L100)*
  - `valid_product_template_attribute_line_ids` (`Many2many`) *(L101)*
  - `never_product_template_attribute_value_ids` (`Many2many` -> `product.template.attribute.value`) *(L102)*
  - `workcenter_id` (`Many2one` -> `mrp.workcenter`) [store=False] *(L113)*
  - `product_tmpl_id` (`Many2one` -> `product.template`) *(L115)*
  - `product_qty` (`Float`) [compute='_compute_product_qty', store=True] *(L116)*
  - `allowed_uom_ids` (`Many2many` -> `uom.uom`) [compute='_compute_allowed_uom_ids'] *(L120)*
  - `uom_id` (`Many2one` -> `uom.uom`) [compute='_compute_uom_id', store=True] *(L121)*
  - `lot_producing_ids` (`Many2many` -> `stock.lot`) [check_company=True] *(L124)*
  - `product_uom_qty` (`Float`) [compute='_compute_product_uom_qty', store=True] *(L128)*
  - `picking_type_id` (`Many2one` -> `stock.picking.type`) [compute='_compute_picking_type_id', store=True, index=True, check_company=True] *(L129)*
  - `location_src_id` (`Many2one` -> `stock.location`) [compute='_compute_location_src_id', store=True, index=True, check_company=True] *(L135)*
- **Key Lifecycle / Hook Methods:**
  - `def _get_moves_finished_values(self)` *(L1415)*
  - `def _get_moves_raw_values(self)` *(L1453)*
  - `def _prepare_stock_lot_values(self)` *(L1719)*
  - `def action_confirm(self)` *(L1765)*
  - `def _get_consumption_issues(self)` *(L1897)* — Compare the quantity consumed of the components to and the expected quantity based on:
  - `def _cal_price(self, consumed_moves)` *(L2074)*
  - `def _post_inventory(self, cancel_backorder)` *(L2078)*
  - `def button_mark_done(self)` *(L2403)*
  - `def _prepare_merge_orig_links(self)` *(L3126)*
  - `def _prepare_finished_extra_vals(self)` *(L3234)*

### `mrp.workorder` in `mrp` (`addons/mrp/models/mrp_workorder.py:15` — `class MrpWorkorder`)
- **Key Relational / Indexed / Computed Fields:**
  - `sequence` (`Integer`) [compute='_compute_sequence', store=True] *(L31)*
  - `barcode` (`Char`) [compute='_compute_barcode', store=True] *(L32)*
  - `workcenter_id` (`Many2one` -> `mrp.workcenter`) [index=True, check_company=True] *(L33)*
  - `product_id` (`Many2one`) *(L38)*
  - `uom_id` (`Many2one`) *(L40)*
  - `product_variant_attributes` (`Many2many` -> `product.template.attribute.value`) *(L41)*
  - `production_id` (`Many2one` -> `mrp.production`) [index='btree', check_company=True] *(L42)*
  - `production_lot_producing_id` (`Many2many` -> `stock.lot`) *(L43)*
  - `production_availability` (`Selection`) [store=True] *(L44)*
  - `production_bom_id` (`Many2one` -> `mrp.bom`) *(L50)*
  - `company_id` (`Many2one`) *(L52)*
  - `qty_producing` (`Float`) [compute='_compute_qty_producing'] *(L54)*
  - `qty_remaining` (`Float`) [compute='_compute_qty_remaining'] *(L57)*
  - `qty_ready` (`Float`) [compute='_compute_qty_ready'] *(L64)*
  - `is_produced` (`Boolean`) [compute='_compute_is_produced'] *(L65)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_timeline_vals(self, duration, date_start, date_end, employee_id)` *(L957)*

### `stock.move` in `mrp` (`addons/mrp/models/stock_move.py:9` — `class StockMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `created_production_id` (`Many2one` -> `mrp.production`) [index=True, check_company=True] *(L30)*
  - `production_id` (`Many2one` -> `mrp.production`) [index='btree_not_null', check_company=True] *(L31)*
  - `raw_material_production_id` (`Many2one` -> `mrp.production`) [index='btree_not_null', check_company=True] *(L33)*
  - `production_group_id` (`Many2one` -> `mrp.production.group`) *(L35)*
  - `unbuild_id` (`Many2one` -> `mrp.unbuild`) [index='btree_not_null', check_company=True] *(L37)*
  - `consume_unbuild_id` (`Many2one` -> `mrp.unbuild`) [index='btree_not_null', check_company=True] *(L39)*
  - `allowed_operation_ids` (`One2many` -> `mrp.routing.workcenter`) *(L41)*
  - `operation_id` (`Many2one` -> `mrp.routing.workcenter`) [check_company=True] *(L43)*
  - `workorder_id` (`Many2one` -> `mrp.workorder`) [index='btree_not_null', check_company=True] *(L46)*
  - `bom_line_id` (`Many2one` -> `mrp.bom.line`) [check_company=True] *(L49)*
  - `byproduct_id` (`Many2one` -> `mrp.bom.byproduct`) [check_company=True] *(L50)*
  - `unit_factor` (`Float`) [compute='_compute_unit_factor', store=True] *(L53)*
  - `should_consume_qty` (`Float`) [compute='_compute_should_consume_qty'] *(L55)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_move_split_vals(self, qty)` *(L493)*
  - `def _prepare_procurement_origin(self)` *(L498)*
  - `def _prepare_phantom_move_values(self, bom_line, product_qty, quantity_done)` *(L507)*
  - `def _prepare_move_line_vals(self, quantity, reserved_quant)` *(L586)*
  - `def _prepare_merge_moves_distinct_fields(self)` (`@api.model`) *(L597)*
  - `def _prepare_merge_negative_moves_excluded_distinct_fields(self)` (`@api.model`) *(L605)*
  - `def _prepare_procurement_values(self)` *(L675)*
  - `def _prepare_scrap_move_vals(self)` *(L721)*

### `stock.rule` in `mrp` (`addons/mrp/models/stock_rule.py:12` — `class StockRule`)
- **Key Lifecycle / Hook Methods:**
  - `def _get_moves_to_assign_domain(self, company_id)` *(L133)*
  - `def _prepare_mo_vals(self, product_id, product_qty, product_uom, location_dest_id, name, origin, company_id, values, bom)` *(L175)*

### `mrp.bom` in `mrp_account` (`addons/mrp_account/models/mrp_bom.py:4` — `class MrpBom`)
- **Key Relational / Indexed / Computed Fields:**
  - `currency_id` (`Many2one` -> `res.currency`) *(L7)*
  - `extra_cost` (`Monetary`) [store=True] *(L8)*

### `mrp.production` in `mrp_account` (`addons/mrp_account/models/mrp_production.py:11` — `class MrpProduction`)
- **Key Relational / Indexed / Computed Fields:**
  - `show_valuation` (`Boolean`) [compute='_compute_show_valuation'] *(L16)*
  - `wip_move_ids` (`Many2many` -> `account.move`) *(L17)*
  - `wip_move_count` (`Integer`) [compute='_compute_wip_move_count'] *(L18)*
- **Key Lifecycle / Hook Methods:**
  - `def _cal_price(self, consumed_moves)` *(L91)* — Set a price unit on the finished move according to `consumed_moves`.
  - `def _post_inventory(self, cancel_backorder)` *(L174)*

### `mrp.workorder` in `mrp_account` (`addons/mrp_account/models/mrp_workorder.py:7` — `class MrpWorkorder`)
- **Key Relational / Indexed / Computed Fields:**
  - `mo_analytic_account_line_ids` (`Many2many` -> `account.analytic.line`) *(L10)*
  - `wc_analytic_account_line_ids` (`Many2many` -> `account.analytic.line`) *(L11)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_analytic_line_values(self, account_field_values, amount, unit_amount)` *(L28)*

### `stock.move` in `mrp_account` (`addons/mrp_account/models/stock_move.py:9` — `class StockMove`)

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
  - `def _prepare_merge_moves_distinct_fields(self)` (`@api.model`) *(L1354)*
  - `def _prepare_merge_negative_moves_excluded_distinct_fields(self)` (`@api.model`) *(L1369)*
  - `def _prepare_procurement_origin(self)` *(L1875)*
  - `def _prepare_procurement_qty(self)` *(L1879)*
  - `def _prepare_procurement_values(self)` *(L1919)* — Prepare specific key for moves or other componenets that will be created from a stock rule
  - `def _prepare_move_line_vals(self, quantity, reserved_quant)` *(L1962)*
  - `def _prepare_move_split_vals(self, qty)` *(L2480)*
  - `def _prepare_scrap_move_vals(self)` *(L2992)*

### `stock.rule` in `stock` (`addons/stock/models/stock_rule.py:42` — `class StockRule`)
- **Key Relational / Indexed / Computed Fields:**
  - `action` (`Selection`) [index=True] *(L64)*
  - `company_id` (`Many2one` -> `res.company`) [index=True] *(L68)*
  - `location_dest_id` (`Many2one` -> `stock.location`) [index=True, check_company=True] *(L71)*
  - `location_src_id` (`Many2one` -> `stock.location`) [index=True, check_company=True] *(L72)*
  - `route_id` (`Many2one` -> `stock.route`) [index=True] *(L77)*
  - `route_company_id` (`Many2one`) *(L78)*
  - `route_sequence` (`Integer`) [store=True] *(L87)*
  - `picking_type_id` (`Many2one` -> `stock.picking.type`) [check_company=True] *(L88)*
  - `picking_type_code_domain` (`Json`) [compute='_compute_picking_type_code_domain'] *(L92)*
  - `partner_address_id` (`Many2one` -> `res.partner`) [check_company=True] *(L94)*
  - `warehouse_id` (`Many2one` -> `stock.warehouse`) [index=True, check_company=True] *(L104)*
  - `rule_message` (`Html`) [compute='_compute_action_message'] *(L111)*
- **Key Lifecycle / Hook Methods:**
  - `def _get_moves_to_assign_domain(self, company_id)` (`@api.model`) *(L673)*

## 3. Unified `ir.access` Rules in Domain

| Addon | Rule ID | Model | Group | Operation | Domain |
| --- | --- | --- | --- | --- | --- |
| `mrp` | `access_mrp_bom_manager` | `mrp.bom` | `mrp.group_mrp_manager` | `crud` | `` |
| `mrp` | `access_mrp_bom_stockuser` | `mrp.bom` | `stock.group_stock_user` | `r` | `` |
| `mrp` | `mrp_bom_rule` | `mrp.bom` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |
| `mrp` | `access_mrp_bom_line_manager` | `mrp.bom.line` | `mrp.group_mrp_manager` | `crud` | `` |
| `mrp` | `access_mrp_bom_line_stockuser` | `mrp.bom.line` | `stock.group_stock_user` | `r` | `` |
| `mrp` | `mrp_bom_line_rule` | `mrp.bom.line` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |
| `mrp` | `access_mrp_production` | `mrp.production` | `mrp.group_mrp_user` | `crud` | `` |
| `mrp` | `access_mrp_production_stock_worker` | `mrp.production` | `stock.group_stock_user` | `r` | `` |
| `mrp` | `mrp_production_rule` | `mrp.production` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `mrp` | `access_mrp_workorder_mrp_user` | `mrp.workorder` | `mrp.group_mrp_user` | `crud` | `` |
| `mrp` | `mrp_workorder_rule` | `mrp.workorder` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `mrp` | `access_stock_move_mrp_user` | `stock.move` | `mrp.group_mrp_user` | `crud` | `` |
| `mrp_account` | `access_mrp_bom_invoice_bom_readonly` | `mrp.bom` | `account.group_account_readonly` | `r` | `` |
| `mrp_account` | `access_mrp_bom_invoice_bom` | `mrp.bom` | `account.group_account_invoice` | `r` | `` |
| `mrp_account` | `access_mrp_bom_line_invoice_bom_readonly` | `mrp.bom.line` | `account.group_account_readonly` | `r` | `` |
| `mrp_account` | `access_mrp_bom_line_invoice_bom` | `mrp.bom.line` | `account.group_account_invoice` | `r` | `` |
| `stock` | `access_stock_move_manager` | `stock.move` | `stock.group_stock_manager` | `crud` | `` |
| `stock` | `access_stock_move_user` | `stock.move` | `stock.group_stock_user` | `cru` | `` |
| `stock` | `stock_move_rule` | `stock.move` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `stock` | `access_stock_rule_stock_manager` | `stock.rule` | `stock.group_stock_manager` | `crud` | `` |
| `stock` | `access_stock_rule_internal` | `stock.rule` | `base.group_user` | `r` | `` |
| `stock` | `product_pulled_flow_comp_rule` | `stock.rule` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |

## 4. Reference CE Test Suites

- `addons/mrp/tests/test_backorder.py`
- `addons/mrp/tests/test_bom.py`
- `addons/mrp/tests/test_byproduct.py`
- `addons/mrp/tests/test_cancel_mo.py`
- `addons/mrp/tests/test_consume_component.py`
- `addons/mrp/tests/test_consumption_warning.py`
- `addons/mrp/tests/test_manual_consumption.py`
- `addons/mrp/tests/test_mrp_product_qty.py`
- `addons/mrp/tests/test_mrp_reports.py`
- `addons/mrp/tests/test_multicompany.py`
- `addons/mrp/tests/test_oee.py`
- `addons/mrp/tests/test_order.py`
- `addons/mrp/tests/test_performance.py`
- `addons/mrp/tests/test_procurement.py`
- `addons/mrp/tests/test_quant.py`
- `addons/mrp/tests/test_replenish.py`
- `addons/mrp/tests/test_stock.py`
- `addons/mrp/tests/test_stock_report.py`
- `addons/mrp/tests/test_traceability.py`
- `addons/mrp/tests/test_unbuild.py`
- `addons/mrp/tests/test_warehouse_multistep_manufacturing.py`
- `addons/mrp/tests/test_workcenter.py`
- `addons/mrp/tests/test_workorder.py`
- `addons/mrp_account/tests/test_analytic_account.py`
- `addons/mrp_account/tests/test_mrp_account.py`
- `addons/mrp_account/tests/test_valuation_layers.py`
- `addons/mrp_account/tests/test_valuation_operation.py`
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
- `addons/purchase/tests/test_access_rights.py`
- `addons/purchase/tests/test_accrued_purchase_orders.py`
- `addons/purchase/tests/test_import_files.py`
- `addons/purchase/tests/test_purchase.py`
- `addons/purchase/tests/test_purchase_dashboard.py`
- `addons/purchase/tests/test_purchase_downpayment.py`
- `addons/purchase/tests/test_purchase_flow.py`
- `addons/purchase/tests/test_purchase_invoice.py`
- `addons/purchase/tests/test_purchase_order_product_catalog.py`
- `addons/purchase/tests/test_purchase_order_report.py`
- `addons/purchase/tests/test_purchase_order_tax_mode.py`
- `addons/purchase/tests/test_purchase_product_catalog.py`
