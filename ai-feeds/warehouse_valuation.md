# Odoo 20.0 CE Domain Dossier: Warehouse Operations, Replenishment & Valuation

> **Business Scenario:** A warehouse receives supplier purchase orders, routes inventory across locations, reserves quants under concurrent pickers, and posts real-time stock valuation entries directly from stock moves.
> **Overlapping CE Addons:** `purchase, purchase_stock, stock, stock_account`
> **Target Models:** `purchase.order, purchase.order.line, stock.picking, stock.move, stock.move.line, stock.quant, stock.rule, product.value`

## 1. End-to-End Flow Hooks (Verified in `odoo-20.0-ref`)

### 1. Confirm Purchase Order (`purchase.order._create_picking()`)
- **Business Action:** Clicks 'Confirm Order' on a Request for Quotation (RFQ) for storable products (type='consu').
- **Business State:** PO moves to 'purchase' state and automatically generates an incoming Receipt (stock.picking).
- **Primary Source:** `addons/purchase_stock/models/purchase_order.py:392` — `def _create_picking(self)`
- **Tables Touched:** `purchase_order, stock_picking, stock_move`

### 2. Reserve & Lock Stock Quants (`stock.quant._update_reserved_quantity()`)
- **Business Action:** Checks availability or moves stock between warehouse locations via push/pull rules.
- **Business State:** Allocates available stock.quant rows onto stock.move.line without overselling across simultaneous pickers.
- **Primary Source:** `addons/stock/models/stock_quant.py:1148` — `def _update_reserved_quantity(self, product_id, location_id, quantity, lot_id, package_id, owner_id, strict)`
- **Tables Touched:** `stock_quant, stock_move_line`

### 3. Validate Receipt & Compute Move Value (`stock.move._action_done()`)
- **Business Action:** Confirms received quantities and clicks 'Validate' on the incoming Receipt.
- **Business State:** Receipt transitions to 'done', updating on-hand stock.quant and PO line qty_received.
- **Primary Source:** `addons/stock_account/models/stock_move.py:247` — `def _action_done(self, cancel_backorder)`
- **Bridge Hook:** `_set_value()` at `addons/stock_account/models/stock_move.py:430`
- **Tables Touched:** `stock_move, stock_quant, product_value`

### 4. Post Automated Valuation Journal Entry (`stock.move._create_account_move()`)
- **Business Action:** Automatically posts perpetual (Anglo-Saxon / automated) inventory valuation entries when moves finish.
- **Business State:** Links generated account.move back to stock.move.account_move_id and posts it to the ledger.
- **Primary Source:** `addons/stock_account/models/stock_move.py:258` — `def _create_account_move(self)`
- **Bridge Hook:** `_get_account_move_line_vals()` at `addons/stock_account/models/stock_move.py:303`
- **Tables Touched:** `account_move, account_move_line, stock_move`

### 5. Create Vendor Bill from PO (`purchase.order.action_create_invoice()`)
- **Business Action:** Clicks 'Create Bill' on the Purchase Order after receiving goods.
- **Business State:** Creates a draft vendor bill (move_type='in_invoice') matched to received quantities.
- **Primary Source:** `addons/purchase/models/purchase_order.py:826` — `def action_create_invoice(self, attachment_ids)`
- **Bridge Hook:** `_prepare_invoice()` at `addons/purchase/models/purchase_order.py:988`
- **Tables Touched:** `account_move, account_move_line, purchase_order_line`

## 2. Model Inheritance & Extension Points

### `purchase.order` in `purchase` (`addons/purchase/models/purchase_order.py:21` — `class PurchaseOrder`)
- **Key Relational / Indexed / Computed Fields:**
  - `name` (`Char`) [index='trigram'] *(L80)*
  - `priority` (`Selection`) [index=True] *(L81)*
  - `date_order` (`Datetime`) [index=True] *(L91)*
  - `date_approve` (`Datetime`) [index=True] *(L93)*
  - `partner_id` (`Many2one` -> `res.partner`) [index=True, check_company=True] *(L94)*
  - `dest_address_id` (`Many2one` -> `res.partner`) [check_company=True] *(L98)*
  - `currency_id` (`Many2one` -> `res.currency`) [compute='_compute_currency_id', store=True] *(L101)*
  - `state` (`Selection`) [index=True] *(L108)*
  - `order_line` (`One2many` -> `purchase.order.line`) *(L121)*
  - `bill_matched_ratio` (`Float`) [compute='_compute_bill_matched_ratio'] *(L128)*
  - `invoice_count` (`Integer`) [compute='_compute_invoice', store=True] *(L129)*
  - `invoice_ids` (`Many2many` -> `account.move`) [compute='_compute_invoice', store=True] *(L130)*
  - `invoice_status` (`Selection`) [compute='_get_invoiced', store=True] *(L131)*
  - `date_planned` (`Datetime`) [compute='_compute_date_planned', store=True, index=True] *(L136)*
  - `date_calendar_start` (`Datetime`) [compute='_compute_date_calendar_start', store=True] *(L139)*
- **Key Lifecycle / Hook Methods:**
  - `def button_confirm(self)` *(L714)*
  - `def _prepare_down_payment_section_values(self)` *(L790)*
  - `def action_create_invoice(self, attachment_ids)` *(L826)* — Create the invoice associated to the PO.
  - `def _prepare_grouped_data(self, rfq)` *(L985)*
  - `def _prepare_invoice(self)` *(L988)* — Prepare the dict of values to create the new invoice for a purchase order.

### `purchase.order.line` in `purchase` (`addons/purchase/models/purchase_order_line.py:13` — `class PurchaseOrderLine`)
- **Key Relational / Indexed / Computed Fields:**
  - `name` (`Text`) [compute='_compute_price_unit_and_date_planned_and_name', store=True] *(L24)*
  - `label` (`Text`) [compute='_compute_label'] *(L26)*
  - `product_uom_qty` (`Float`) [compute='_compute_product_uom_qty', store=True] *(L29)*
  - `date_planned` (`Datetime`) [compute='_compute_price_unit_and_date_planned_and_name', store=True, index=True] *(L30)*
  - `discount` (`Float`) [compute='_compute_price_unit_and_date_planned_and_name', store=True] *(L34)*
  - `tax_ids` (`Many2many` -> `account.tax`) *(L39)*
  - `allowed_uom_ids` (`Many2many` -> `uom.uom`) [compute='_compute_allowed_uom_ids'] *(L48)*
  - `uom_id` (`Many2one` -> `uom.uom`) *(L49)*
  - `product_id` (`Many2one` -> `product.product`) [index='btree_not_null'] *(L50)*
  - `price_unit` (`Float`) [compute='_compute_price_unit_and_date_planned_and_name', store=True] *(L52)*
  - `price_unit_product_uom` (`Float`) [compute='_compute_price_unit_product_uom', store=True] *(L55)*
  - `price_unit_discounted` (`Float`) [compute='_compute_price_unit_discounted'] *(L58)*
  - `price_subtotal` (`Monetary`) [compute='_compute_amount', store=True] *(L60)*
  - `price_subtotal_to_invoice` (`Monetary`) [compute='_compute_price_subtotal_to_invoice'] *(L61)*
  - `price_total` (`Monetary`) [compute='_compute_amount', store=True] *(L62)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_base_line_for_taxes_computation(self)` *(L167)* — Convert the current record to a dictionary in order to use the generic taxes computation method
  - `def _prepare_qty_invoiced(self)` *(L261)*
  - `def _prepare_qty_received(self)` *(L317)*
  - `def _prepare_account_move_line(self, move)` *(L791)*
  - `def _prepare_add_missing_fields(self, values)` (`@api.model`) *(L814)* — Deduce missing required fields from the onchange
  - `def _prepare_purchase_order_line(self, product_id, product_qty, product_uom, company_id, partner_id, po)` (`@api.model`) *(L827)*

### `purchase.order` in `purchase_stock` (`addons/purchase_stock/models/purchase_order.py:13` — `class PurchaseOrder`)
- **Key Relational / Indexed / Computed Fields:**
  - `incoming_picking_count` (`Integer`) [compute='_compute_incoming_picking_count'] *(L20)*
  - `picking_ids` (`Many2many` -> `stock.picking`) [compute='_compute_picking_ids', store=True] *(L21)*
  - `dest_address_id` (`Many2one` -> `res.partner`) [compute='_compute_dest_address_id', store=True] *(L22)*
  - `picking_type_id` (`Many2one` -> `stock.picking.type`) [index=True] *(L23)*
  - `reference_ids` (`Many2many` -> `stock.reference`) *(L27)*
  - `is_shipped` (`Boolean`) [compute='_compute_is_shipped'] *(L30)*
  - `effective_date` (`Datetime`) [compute='_compute_effective_date', store=True] *(L31)*
  - `date_promised` (`Datetime`) [compute='_compute_date_promised', store=True, index=True] *(L34)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_grouped_data(self, rfq)` *(L217)*
  - `def _prepare_reference_vals(self)` *(L386)*
  - `def _create_picking(self)` *(L392)*

### `purchase.order.line` in `purchase_stock` (`addons/purchase_stock/models/purchase_order_line.py:11` — `class PurchaseOrderLine`)
- **Key Relational / Indexed / Computed Fields:**
  - `move_ids` (`One2many` -> `stock.move`) *(L29)*
  - `orderpoint_id` (`Many2one` -> `stock.warehouse.orderpoint`) [index='btree_not_null'] *(L30)*
  - `move_dest_ids` (`Many2many` -> `stock.move`) *(L31)*
  - `forecasted_issue` (`Boolean`) [compute='_compute_forecasted_issue'] *(L34)*
  - `forecasted_location_id` (`Many2one` -> `stock.location`) *(L36)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_qty_received(self)` *(L61)*
  - `def _prepare_stock_moves(self, picking)` *(L232)* — Prepare the stock moves data for one order line. This function returns a list of
  - `def _prepare_stock_move_vals(self, picking, price_unit, product_uom_qty, product_uom)` *(L309)*
  - `def _prepare_account_move_line(self, move)` *(L358)*
  - `def _prepare_purchase_order_line_from_procurement(self, product_id, product_qty, product_uom, location_dest_id, name, origin, company_id, values, po)` (`@api.model`) *(L375)*
  - `def _create_stock_moves(self, picking)` *(L407)*

### `stock.picking` in `purchase_stock` (`addons/purchase_stock/models/stock.py:10` — `class StockPicking`)
- **Key Relational / Indexed / Computed Fields:**
  - `purchase_id` (`Many2one` -> `purchase.order`) *(L13)*
  - `days_to_arrive` (`Datetime`) [compute='_compute_effective_date'] *(L17)*
  - `delay_pass` (`Datetime`) [compute='_compute_date_order', index=True] *(L18)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_return_move_default_values(self, move_id)` *(L48)*
  - `def _action_done(self)` *(L54)*

### `stock.move` in `purchase_stock` (`addons/purchase_stock/models/stock_move.py:10` — `class StockMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `purchase_line_id` (`Many2one` -> `purchase.order.line`) [index='btree_not_null'] *(L13)*
  - `created_purchase_line_ids` (`Many2many` -> `purchase.order.line`) *(L16)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_merge_moves_distinct_fields(self)` (`@api.model`) *(L21)*
  - `def _prepare_merge_negative_moves_excluded_distinct_fields(self)` (`@api.model`) *(L27)*
  - `def _prepare_move_split_vals(self, uom_qty)` *(L115)*

### `stock.rule` in `purchase_stock` (`addons/purchase_stock/models/stock_rule.py:15` — `class StockRule`)
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_purchase_order(self, company_id, origins, values)` *(L293)* — Create a purchase order for procuremets that share the same domain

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
  - `def _update_reserved_quantity(self, need, location_id, lot_id, package_id, owner_id, strict)` *(L1995)* — Create or update move lines and reserves quantity from quants
  - `def _update_reserved_quantity_vals(self, need, location_id, lot_id, package_id, owner_id, strict)` *(L2007)*
  - `def _action_done(self, cancel_backorder)` *(L2361)*
  - `def _prepare_move_split_vals(self, qty)` *(L2480)*
  - `def _prepare_scrap_move_vals(self)` *(L2992)*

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
  - `def _prepare_new_lot_vals(self)` *(L797)*
  - `def _prepare_package_history_vals(self)` *(L1039)*
  - `def _prepare_stock_move_vals(self)` (`@api.model`) *(L1048)*
  - `def _prepare_merge_distinct_fields(self)` (`@api.model`) *(L1288)*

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
  - `def _prepare_return_move_default_values(self, move_id)` *(L941)*
  - `def _prepare_return_picking_default_values(self)` *(L992)*
  - `def _action_done(self)` *(L1028)* — Call `_action_done` on the `stock.move` of the `stock.picking` in `self`.
  - `def _prepare_entire_pack_move_line_vals(self, packages)` *(L1992)* — Prepares the move line values for every packages within packages and their children that contain products.

### `stock.quant` in `stock` (`addons/stock/models/stock_quant.py:20` — `class StockQuant`)
- **Key Relational / Indexed / Computed Fields:**
  - `product_id` (`Many2one` -> `product.product`) [index=True, check_company=True] *(L47)*
  - `product_tmpl_id` (`Many2one` -> `product.template`) *(L51)*
  - `uom_id` (`Many2one` -> `uom.uom`) *(L54)*
  - `company_id` (`Many2one`) [store=True, index='btree_not_null'] *(L58)*
  - `location_id` (`Many2one` -> `stock.location`) [index=True] *(L59)*
  - `warehouse_id` (`Many2one` -> `stock.warehouse`) *(L63)*
  - `storage_category_id` (`Many2one`) *(L64)*
  - `lot_id` (`Many2one` -> `stock.lot`) [index=True, check_company=True] *(L66)*
  - `sn_duplicated` (`Boolean`) [compute='_compute_sn_duplicated'] *(L71)*
  - `package_id` (`Many2one` -> `stock.package`) [index=True, check_company=True] *(L72)*
  - `owner_id` (`Many2one` -> `res.partner`) [index='btree_not_null', check_company=True] *(L76)*
  - `available_quantity` (`Float`) [compute='_compute_available_quantity'] *(L89)*
  - `on_hand` (`Boolean`) [store=False] *(L95)*
  - `product_categ_id` (`Many2one`) *(L96)*
  - `inventory_quantity_auto_apply` (`Float`) [compute='_compute_inventory_quantity_auto_apply'] *(L102)*
- **Key Lifecycle / Hook Methods:**
  - `def _update_reserved_quantity(self, product_id, location_id, quantity, lot_id, package_id, owner_id, strict)` (`@api.model`) *(L1148)* — Increase or decrease `reserved_quantity` of a set of quants for a given set of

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

### `product.value` in `stock_account` (`addons/stock_account/models/product_value.py:4` — `class ProductValue`)
- **Key Relational / Indexed / Computed Fields:**
  - `product_id` (`Many2one` -> `product.product`) [index=True] *(L17)*
  - `lot_id` (`Many2one` -> `stock.lot`) *(L19)*
  - `move_id` (`Many2one` -> `stock.move`) [index='btree_not_null'] *(L20)*
  - `adjustment` (`Monetary`) [compute='_compute_adjustment'] *(L27)*
  - `company_id` (`Many2one` -> `res.company`) [compute='_compute_company_id', store=True, index=True] *(L29)*
  - `currency_id` (`Many2one` -> `res.currency`) *(L32)*
  - `user_id` (`Many2one` -> `res.users`) *(L34)*
  - `current_value_details` (`Char`) [compute='_compute_current_value_details'] *(L42)*
  - `current_value_description` (`Text`) [compute='_compute_value_description'] *(L43)*
  - `computed_value_description` (`Text`) [compute='_compute_value_description'] *(L44)*
  - `account_move_id` (`Many2one` -> `account.move`) [index='btree_not_null'] *(L46)*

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
  - `def _create_account_move(self)` *(L258)* — Create account move for specific location or analytic.
  - `def _set_value(self, recompute_date, skip_check)` *(L430)* — Set the value of the move.
  - `def _prepare_analytic_lines(self)` *(L840)*
  - `def _prepare_analytic_line_values(self, account_field_values, amount, unit_amount)` *(L871)*

### `stock.move.line` in `stock_account` (`addons/stock_account/models/stock_move_line.py:4` — `class StockMoveLine`)

### `stock.picking` in `stock_account` (`addons/stock_account/models/stock_picking.py:7` — `class StockPicking`)
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_return_move_default_values(self, move_id)` *(L12)*

### `stock.quant` in `stock_account` (`addons/stock_account/models/stock_quant.py:7` — `class StockQuant`)
- **Key Relational / Indexed / Computed Fields:**
  - `value` (`Monetary`) [compute='_compute_value'] *(L10)*
  - `currency_id` (`Many2one` -> `res.currency`) *(L11)*
  - `cost_method` (`Selection`) [compute='_compute_cost_method'] *(L17)*

## 3. Unified `ir.access` Rules in Domain

| Addon | Rule ID | Model | Group | Operation | Domain |
| --- | --- | --- | --- | --- | --- |
| `purchase` | `purchase_order_user_rule` | `purchase.order` | `purchase.group_purchase_user` | `crud` | `` |
| `purchase` | `purchase_order_invoicing_readonly_rule` | `purchase.order` | `account.group_account_readonly` | `r` | `` |
| `purchase` | `purchase_order_invoicing_rule` | `purchase.order` | `account.group_account_invoice` | `ru` | `` |
| `purchase` | `portal_purchase_order_user_rule` | `purchase.order` | `base.group_portal` | `r` | `[('partner_id', 'child_of', [user.commercial_partner_id.id])]` |
| `purchase` | `purchase_order_comp_rule` | `purchase.order` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `purchase` | `purchase_order_line_user_rule` | `purchase.order.line` | `purchase.group_purchase_user` | `crud` | `` |
| `purchase` | `purchase_order_line_invoicing_readonly_rule` | `purchase.order.line` | `account.group_account_readonly` | `r` | `` |
| `purchase` | `purchase_order_line_invoicing_rule` | `purchase.order.line` | `account.group_account_invoice` | `ru` | `` |
| `purchase` | `purchase_order_line_rule` | `purchase.order.line` | `base.group_portal` | `r` | `[('order_id','access','read')]` |
| `purchase` | `purchase_order_line_comp_rule` | `purchase.order.line` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `purchase_stock` | `purchase_order_stock_user_rule` | `purchase.order` | `stock.group_stock_user` | `r` | `` |
| `purchase_stock` | `purchase_order_line_stock_user_rule` | `purchase.order.line` | `stock.group_stock_user` | `r` | `` |
| `purchase_stock` | `access_stock_picking_purchase_user` | `stock.picking` | `purchase.group_purchase_user` | `crud` | `` |
| `purchase_stock` | `access_stock_move_purchase_user` | `stock.move` | `purchase.group_purchase_user` | `cru` | `` |
| `purchase_stock` | `access_stock_move_purchase_user_manager` | `stock.move` | `purchase.group_purchase_manager` | `crud` | `` |
| `stock` | `access_stock_picking_user` | `stock.picking` | `stock.group_stock_user` | `crud` | `` |
| `stock` | `stock_picking_rule` | `stock.picking` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `stock` | `access_stock_move_manager` | `stock.move` | `stock.group_stock_manager` | `crud` | `` |
| `stock` | `access_stock_move_user` | `stock.move` | `stock.group_stock_user` | `cru` | `` |
| `stock` | `stock_move_rule` | `stock.move` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `stock` | `access_stock_quant_user` | `stock.quant` | `stock.group_stock_user` | `cru` | `` |
| `stock` | `access_stock_quant_all` | `stock.quant` | `base.group_user` | `r` | `` |
| `stock` | `stock_quant_rule` | `stock.quant` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |
| `stock` | `access_stock_rule_stock_manager` | `stock.rule` | `stock.group_stock_manager` | `crud` | `` |
| `stock` | `access_stock_rule_internal` | `stock.rule` | `base.group_user` | `r` | `` |
| `stock` | `product_pulled_flow_comp_rule` | `stock.rule` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |
| `stock` | `access_stock_move_line_all` | `stock.move.line` | `base.group_user` | `crud` | `` |
| `stock` | `stock_move_line_rule` | `stock.move.line` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |
| `stock_account` | `access_product_value_stock_manager` | `product.value` | `stock.group_stock_manager` | `crud` | `` |
| `stock_account` | `access_product_value_account_manager` | `product.value` | `account.group_account_manager` | `crud` | `` |
| `stock_account` | `product_value_rule` | `product.value` | `(global)` | `crud` | `[('company_id','in', company_ids)]` |
| `stock_account` | `access_stock_picking_invoicing_payments_readonly` | `stock.picking` | `account.group_account_readonly` | `r` | `` |
| `stock_account` | `access_stock_picking_invoicing_payments` | `stock.picking` | `account.group_account_invoice` | `cru` | `` |
| `stock_account` | `access_stock_move_invoicing_payments_readonly` | `stock.move` | `account.group_account_readonly` | `r` | `` |
| `stock_account` | `access_stock_move_invoicing_payments` | `stock.move` | `account.group_account_invoice` | `cru` | `` |

## 4. Reference CE Test Suites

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
- `addons/purchase_stock/tests/test_account.py`
- `addons/purchase_stock/tests/test_create_picking.py`
- `addons/purchase_stock/tests/test_move_cancel_propagation.py`
- `addons/purchase_stock/tests/test_old_rules.py`
- `addons/purchase_stock/tests/test_onchange_product.py`
- `addons/purchase_stock/tests/test_product_template.py`
- `addons/purchase_stock/tests/test_purchase_delete_order.py`
- `addons/purchase_stock/tests/test_purchase_lead_time.py`
- `addons/purchase_stock/tests/test_purchase_order.py`
- `addons/purchase_stock/tests/test_purchase_order_process.py`
- `addons/purchase_stock/tests/test_purchase_order_suggest.py`
- `addons/purchase_stock/tests/test_purchase_stock_accrued_entries.py`
- `addons/purchase_stock/tests/test_purchase_stock_report.py`
- `addons/purchase_stock/tests/test_reordering_rule.py`
- `addons/purchase_stock/tests/test_replenish_wizard.py`
- `addons/purchase_stock/tests/test_routes.py`
- `addons/purchase_stock/tests/test_stock.py`
- `addons/purchase_stock/tests/test_stock_orderpoint.py`
- `addons/purchase_stock/tests/test_stock_valuation.py`
- `addons/purchase_stock/tests/test_stockvaluation.py`
- `addons/purchase_stock/tests/test_supplier.py`
- `addons/purchase_stock/tests/test_uninstall.py`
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
