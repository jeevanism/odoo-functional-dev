# Odoo 20.0 CE Domain Dossier: High-Volume B2B Sales & Fulfillment

> **Business Scenario:** A company sells products from catalog, confirms customer orders, reserves warehouse stock, ships deliveries (including backorders), and generates posted customer invoices.
> **Overlapping CE Addons:** `sale, sale_stock, stock, account`
> **Target Models:** `sale.order, sale.order.line, stock.picking, stock.move, stock.move.line, stock.rule, account.move, account.move.line`

## 1. End-to-End Flow Hooks (Verified in `odoo-20.0-ref`)

### 1. Confirm Sales Order (`sale.order._action_confirm()`)
- **Business Action:** Clicks 'Confirm' on a Draft Quotation with storable products.
- **Business State:** Order moves from Draft/Sent to Confirmed ('sale'). Warehouse demand is created without waiting for manual warehouse entry.
- **Primary Source:** `addons/sale_stock/models/sale_order.py:204` — `def _action_confirm(self)`
- **Tables Touched:** `sale_order, stock_picking, stock_move`

### 2. Run Procurement & Stock Rules (`sale.order.line._action_launch_stock_rule()`)
- **Business Action:** Evaluates warehouse routes (Pull/Push, MTO, multi-step Pick->Pack->Ship).
- **Business State:** Determines which warehouse locations supply the goods and groups moves into pickings by partner, warehouse, and procurement group.
- **Primary Source:** `addons/sale_stock/models/sale_order_line.py:379` — `def _action_launch_stock_rule(self, *, previous_product_uom_qty)`
- **Bridge Hook:** `_prepare_procurement_values()` at `addons/sale_stock/models/sale_order_line.py:271`
- **Tables Touched:** `stock_move, stock_move_line, stock_quant`

### 3. Validate Warehouse Delivery (`stock.picking.button_validate()`)
- **Business Action:** Verifies picked quantities (or creates a backorder) and clicks 'Validate' on the Delivery Order.
- **Business State:** Picking moves to 'done'. On sale.order.line, qty_delivered updates automatically, unlocking invoiceable quantities.
- **Primary Source:** `addons/stock/models/stock_picking.py:1211` — `def button_validate(self)`
- **Bridge Hook:** `_action_done()` at `addons/stock/models/stock_picking.py:1028`
- **Tables Touched:** `stock_picking, stock_move, stock_move_line, stock_quant`

### 4. Generate Customer Invoice (`sale.order._create_invoices()`)
- **Business Action:** Clicks 'Create Invoice' (regular or down payment) from the Sales Order.
- **Business State:** Draft customer invoice (account.move with move_type='out_invoice') is created and linked back to the order.
- **Primary Source:** `addons/sale/models/sale_order.py:2041` — `def _create_invoices(self, final, grouped)`
- **Bridge Hook:** `_prepare_invoice()` at `addons/sale/models/sale_order.py:1845`
- **Tables Touched:** `account_move, account_move_line, sale_order_line_invoice_rel`

### 5. Post Invoice to General Ledger (`account.move._post()`)
- **Business Action:** Clicks 'Confirm' on the Draft Invoice.
- **Business State:** Invoice receives its official sequence number and transitions from 'draft' to 'posted' (status_in_payment='not_paid').
- **Primary Source:** `addons/account/models/account_move.py:6229` — `def _post(self, soft)`
- **Bridge Hook:** `_check_balanced()` at `addons/account/models/account_move.py:2968`
- **Tables Touched:** `account_move, account_move_line`

## 2. Model Inheritance & Extension Points

### `account.move` in `sale` (`addons/sale/models/account_move.py:7` — `class AccountMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `team_id` (`Many2one` -> `crm.team`) [compute='_compute_team_id', store=True] *(L11)*
  - `campaign_id` (`Many2one`) *(L23)*
  - `medium_id` (`Many2one`) *(L24)*
  - `source_id` (`Many2one`) *(L25)*
  - `sale_order_count` (`Integer`) [compute='_compute_origin_so_count'] *(L26)*
  - `sale_warning_text` (`Text`) [compute='_compute_sale_warning_text'] *(L29)*
  - `service_line_count` (`Integer`) [compute='_compute_service_line_count'] *(L34)*
- **Key Lifecycle / Hook Methods:**
  - `def _post(self, soft)` *(L161)*

### `account.move.line` in `sale` (`addons/sale/models/account_move_line.py:8` — `class AccountMoveLine`)
- **Key Relational / Indexed / Computed Fields:**
  - `sale_line_ids` (`Many2many` -> `sale.order.line`) *(L12)*
  - `sale_line_warn_msg` (`Text`) [compute='_compute_sale_line_warn_msg'] *(L21)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_analytic_lines(self)` *(L51)*

### `sale.order` in `sale` (`addons/sale/models/sale_order.py:34` — `class SaleOrder`)
- **Key Relational / Indexed / Computed Fields:**
  - `name` (`Char`) [index='trigram'] *(L64)*
  - `company_id` (`Many2one` -> `res.company`) [index=True] *(L73)*
  - `partner_id` (`Many2one` -> `res.partner`) [index=True, check_company=True] *(L76)*
  - `state` (`Selection`) [index=True] *(L85)*
  - `has_archived_products` (`Boolean`) [compute='_compute_has_archived_products'] *(L103)*
  - `create_date` (`Datetime`) [index=True] *(L106)*
  - `delivery_date` (`Datetime`) [compute='_compute_delivery_date'] *(L116)*
  - `pending_email_template_id` (`Many2one` -> `mail.template`) *(L131)*
  - `require_signature` (`Boolean`) [compute='_compute_require_signature', store=True] *(L138)*
  - `prepayment_percent` (`Float`) [compute='_compute_prepayment_percent', store=True] *(L146)*
  - `prepayment_amount` (`Monetary`) [compute='_compute_prepayment_amount'] *(L154)*
  - `validity_date` (`Date`) [compute='_compute_validity_date', store=True] *(L169)*
  - `journal_id` (`Many2one` -> `account.journal`) [compute='_compute_journal_id', store=True, check_company=True] *(L179)*
  - `document_tax_mode` (`Selection`) [compute='_compute_document_tax_mode', store=True] *(L191)*
  - `note` (`Html`) [compute='_compute_note', store=True] *(L201)*
- **Key Lifecycle / Hook Methods:**
  - `def action_confirm(self)` *(L1623)* — Confirm the given quotation(s) and set their confirmation dates.
  - `def _prepare_confirmation_values(self)` *(L1668)* — Prepare the sales order confirmation values.
  - `def _action_confirm(self)` *(L1678)* — Provide a hook method between confirmation and lock/confirmation mail generation.
  - `def _prepare_invoice(self)` *(L1845)* — Prepare the dict of values to create the new invoice for a sales order. This method may be
  - `def _create_invoices(self, final, grouped)` *(L2041)* — Create invoice(s) for the given Sales Order(s).
  - `def _prepare_analytic_account_data(self, prefix, plan_id)` *(L2508)* — Prepare SO analytic account creation values.
  - `def _prepare_down_payment_section_line(self, **optional_values)` *(L2528)* — Prepare the values to create a new down payment section.
  - `def _prepare_down_payment_line_section_values(self)` *(L2592)* — Prepare the values to create a section line for the down payment on the current SO.
  - `def _prepare_down_payment_line_values_from_base_line(self, base_line)` *(L2600)* — Convert the base line passed as parameter representing a down payment into a

### `sale.order.line` in `sale` (`addons/sale/models/sale_order_line.py:12` — `class SaleOrderLine`)
- **Key Relational / Indexed / Computed Fields:**
  - `order_id` (`Many2one` -> `sale.order`) [index=True] *(L42)*
  - `company_id` (`Many2one`) [store=True, index=True] *(L53)*
  - `currency_id` (`Many2one`) [store=True] *(L56)*
  - `order_partner_id` (`Many2one`) [store=True, index=True] *(L62)*
  - `salesman_id` (`Many2one`) [store=True] *(L65)*
  - `state` (`Selection`) [store=True] *(L68)*
  - `tax_country_id` (`Many2one`) *(L71)*
  - `product_id` (`Many2one` -> `product.product`) [index='btree_not_null', check_company=True] *(L98)*
  - `product_template_id` (`Many2one` -> `product.template`) [compute='_compute_product_template_id'] *(L107)*
  - `product_template_attribute_value_ids` (`Many2many`) *(L121)*
  - `product_custom_attribute_value_ids` (`One2many` -> `product.attribute.custom.value`) [compute='_compute_custom_attribute_values', store=True] *(L124)*
  - `product_no_variant_attribute_value_ids` (`Many2many` -> `product.template.attribute.value`) [compute='_compute_no_variant_attribute_values', store=True] *(L137)*
  - `is_product_archived` (`Boolean`) [compute='_compute_is_product_archived'] *(L146)*
  - `name` (`Text`) [compute='_compute_name', store=True] *(L148)*
  - `label` (`Text`) [compute='_compute_label'] *(L151)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_base_line_for_taxes_computation(self, **kwargs)` *(L1048)* — Convert the current record to a dictionary in order to use the generic taxes computation
  - `def _prepare_qty_delivered(self)` *(L1183)*
  - `def _prepare_qty_invoiced(self)` *(L1305)*
  - `def _prepare_invoice_lines_vals_list(self, **optional_values)` *(L2070)*
  - `def _prepare_invoice_line(self, **optional_values)` *(L2073)* — Prepare the values to create the new invoice line for a sales order line.
  - `def _prepare_procurement_values(self)` *(L2128)* — Prepare specific key for moves or other components that will be created from a stock rule

### `account.move` in `sale_stock` (`addons/sale_stock/models/account_move.py:9` — `class AccountMove`)

### `account.move.line` in `sale_stock` (`addons/sale_stock/models/account_move.py:121` — `class AccountMoveLine`)

### `sale.order` in `sale_stock` (`addons/sale_stock/models/sale_order.py:16` — `class SaleOrder`)
- **Key Relational / Indexed / Computed Fields:**
  - `warehouse_id` (`Many2one` -> `stock.warehouse`) [compute='_compute_warehouse_id', store=True] *(L23)*
  - `picking_ids` (`One2many` -> `stock.picking`) *(L29)*
  - `delivery_count` (`Integer`) [compute='_compute_picking_ids'] *(L30)*
  - `late_availability` (`Boolean`) [compute='_compute_late_availability'] *(L31)*
  - `stock_reference_ids` (`Many2many` -> `stock.reference`) *(L37)*
  - `effective_date` (`Datetime`) [compute='_compute_effective_date', store=True] *(L40)*
  - `json_popover` (`Char`) [compute='_compute_json_popover'] *(L45)*
  - `show_json_popover` (`Boolean`) [compute='_compute_json_popover'] *(L46)*
- **Key Lifecycle / Hook Methods:**
  - `def _action_confirm(self)` *(L204)*
  - `def _prepare_invoice(self)` *(L312)*

### `sale.order.line` in `sale_stock` (`addons/sale_stock/models/sale_order_line.py:12` — `class SaleOrderLine`)
- **Key Relational / Indexed / Computed Fields:**
  - `route_ids` (`Many2many` -> `stock.route`) *(L16)*
  - `move_ids` (`One2many` -> `stock.move`) *(L17)*
  - `forecast_expected_date` (`Datetime`) [compute='_compute_qty_at_date'] *(L18)*
  - `free_qty_today` (`Float`) [compute='_compute_qty_at_date'] *(L19)*
  - `warehouse_id` (`Many2one` -> `stock.warehouse`) [compute='_compute_warehouse_id', store=True] *(L20)*
  - `qty_to_deliver` (`Float`) [compute='_compute_qty_to_deliver'] *(L21)*
  - `is_mto` (`Boolean`) [compute='_compute_is_mto'] *(L22)*
  - `display_qty_widget` (`Boolean`) [compute='_compute_qty_to_deliver'] *(L23)*
  - `customer_lead` (`Integer`) [store=True] *(L24)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_qty_delivered(self)` *(L185)*
  - `def _prepare_procurement_values(self)` *(L271)* — Prepare specific key for moves or other components that will be created from a stock rule
  - `def _prepare_reference_vals(self)` *(L364)*
  - `def _action_launch_stock_rule(self, *, previous_product_uom_qty)` *(L379)* — Launch procurement run method with required/custom fields generated by a

### `stock.move` in `sale_stock` (`addons/sale_stock/models/stock.py:15` — `class StockMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `sale_line_id` (`Many2one` -> `sale.order.line`) [index='btree_not_null'] *(L17)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_merge_moves_distinct_fields(self)` (`@api.model`) *(L148)*
  - `def _assign_picking_post_process(self, new)` *(L185)*
  - `def _prepare_procurement_values(self)` *(L205)*
  - `def _prepare_return_data(self)` *(L235)* — Get return line data for the portal return label flow.

### `stock.move.line` in `sale_stock` (`addons/sale_stock/models/stock.py:251` — `class StockMoveLine`)

### `stock.rule` in `sale_stock` (`addons/sale_stock/models/stock.py:258` — `class StockRule`)

### `stock.picking` in `sale_stock` (`addons/sale_stock/models/stock.py:267` — `class StockPicking`)
- **Key Relational / Indexed / Computed Fields:**
  - `sale_id` (`Many2one` -> `sale.order`) [compute='_compute_sale_id', store=True, index='btree_not_null'] *(L271)*
  - `return_reason_id` (`Many2one` -> `return.reason`) *(L273)*
- **Key Lifecycle / Hook Methods:**
  - `def _action_done(self)` *(L310)*
  - `def _prepare_return_move_default_values(self, move_id)` *(L407)*
  - `def _prepare_return_picking_default_values(self)` *(L413)*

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
  - `def _assign_picking(self)` *(L1636)* — Try to assign the moves to an existing picking that has not been
  - `def _assign_picking_values(self, picking)` *(L1669)*
  - `def _assign_picking_post_process(self, new)` *(L1681)*
  - `def _action_confirm(self, merge, merge_into, create_proc)` *(L1780)* — Confirms stock move or put it in waiting if it's linked to another move.
  - `def _prepare_procurement_origin(self)` *(L1875)*
  - `def _prepare_procurement_qty(self)` *(L1879)*
  - `def _prepare_procurement_values(self)` *(L1919)* — Prepare specific key for moves or other componenets that will be created from a stock rule
  - `def _prepare_move_line_vals(self, quantity, reserved_quant)` *(L1962)*
  - `def _action_assign(self, force_qty)` *(L2145)* — Reserve stock moves by creating their stock move lines. A stock move is
  - `def _action_done(self, cancel_backorder)` *(L2361)*
  - `def _prepare_move_split_vals(self, qty)` *(L2480)*
  - `def _post_process_created_moves(self)` *(L2537)*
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
  - `def _post_put_in_pack_hook(self, package)` *(L1163)*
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
  - `def action_confirm(self)` *(L798)*
  - `def _prepare_return_move_default_values(self, move_id)` *(L941)*
  - `def _prepare_return_picking_default_values(self)` *(L992)*
  - `def _action_done(self)` *(L1028)* — Call `_action_done` on the `stock.move` of the `stock.picking` in `self`.
  - `def button_validate(self)` *(L1211)*
  - `def _prepare_entire_pack_move_line_vals(self, packages)` *(L1992)* — Prepares the move line values for every packages within packages and their children that contain products.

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

### `account.move` in `account` (`addons/account/models/account_bank_statement_line.py:896` — `class AccountMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `statement_line_ids` (`One2many` -> `account.bank.statement.line`) *(L899)*

### `account.move` in `account` (`addons/account/models/account_move.py:81` — `class AccountMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `name` (`Char`) [compute='_compute_name', store=True, index='trigram'] *(L118)*
  - `name_placeholder` (`Char`) [compute='_compute_name_placeholder'] *(L125)*
  - `ref` (`Char`) [index='trigram'] *(L126)*
  - `date` (`Date`) [compute='_compute_date', store=True, index=True] *(L132)*
  - `move_type` (`Selection`) [index=True] *(L152)*
  - `is_storno` (`Boolean`) [compute='_compute_is_storno'] *(L169)*
  - `journal_id` (`Many2one` -> `account.journal`) [compute='_compute_journal_id', store=True, check_company=True] *(L170)*
  - `journal_group_id` (`Many2one` -> `account.journal.group`) [store=False] *(L178)*
  - `journal_company_id` (`Many2one` -> `res.company`) *(L184)*
  - `company_id` (`Many2one` -> `res.company`) [compute='_compute_company_id', store=True, index=True] *(L189)*
  - `line_ids` (`One2many` -> `account.move.line`) *(L195)*
  - `exchange_diff_partial_ids` (`One2many` -> `account.partial.reconcile`) *(L203)*
  - `origin_payment_id` (`Many2one` -> `account.payment`) [index='btree_not_null', check_company=True] *(L210)*
  - `matched_payment_ids` (`Many2many` -> `account.payment`) *(L217)*
  - `reconciled_payment_ids` (`Many2many` -> `account.payment`) [compute='_compute_reconciled_payment_ids'] *(L225)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_payments_widget_reconciled_info(self, partial_info)` *(L1583)* — Build an entry in invoice_payments_widget['content'].
  - `def _prepare_product_base_line_for_taxes_computation(self, product_line)` *(L1683)* — Convert an account.move.line having display_type='product' into a base line for the taxes computation.
  - `def _prepare_epd_base_line_for_taxes_computation(self, epd_line)` *(L1711)* — Convert an account.move.line having display_type='epd' into a base line for the taxes computation.
  - `def _prepare_epd_base_lines_for_taxes_computation_from_base_lines(self, base_lines)` *(L1733)* — Anticipate the epd lines to be generated from the base lines passed as parameter.
  - `def _prepare_cash_rounding_base_line_for_taxes_computation(self, cash_rounding_line)` *(L1766)* — Convert an account.move.line having display_type='rounding' into a base line for the taxes computation.
  - `def _prepare_tax_line_for_taxes_computation(self, tax_line)` *(L1788)* — Convert an account.move.line having display_type='tax' into a tax line for the taxes computation.
  - `def _prepare_non_deductible_base_line_for_taxes_computation(self, non_deductible_line)` *(L1800)* — Convert an account.move.line having display_type='non_deductible' into a base line for the taxes computation.
  - `def _prepare_non_deductible_base_lines_for_taxes_computation_from_base_lines(self, base_lines)` *(L1821)* — Anticipate the non deductible lines to be generated from the base lines passed as parameter.
  - `def _post_process_link_to_purchase_order(self, invoice)` (`@api.model`) *(L5152)*
  - `def _prepare_tax_lines_for_taxes_computation(self, tax_amls, round_from_tax_lines)` *(L5160)*
  - `def _prepare_invoice_aggregated_taxes(self, filter_invl_to_apply, filter_tax_values_to_apply, grouping_key_generator, round_from_tax_lines, postfix_function)` *(L5165)* — This method is deprecated and will be removed in the next version.
  - `def _post(self, soft)` *(L6229)* — Post/Validate the documents.
  - `def _prepare_edi_vals_to_export(self)` *(L7826)* — The purpose of this helper is to prepare values in order to export an invoice through the EDI system.

### `account.move.line` in `account` (`addons/account/models/account_move_line.py:22` — `class AccountMoveLine`)
- **Key Relational / Indexed / Computed Fields:**
  - `move_id` (`Many2one` -> `account.move`) [index=True, check_company=True] *(L41)*
  - `journal_id` (`Many2one`) [store=True, index=True] *(L51)*
  - `journal_group_id` (`Many2one` -> `account.journal.group`) [store=False] *(L57)*
  - `company_id` (`Many2one`) [store=True, index=True] *(L64)*
  - `company_currency_id` (`Many2one`) [store=True] *(L68)*
  - `move_name` (`Char`) [store=True, index='btree'] *(L72)*
  - `parent_state` (`Selection`) [store=True] *(L77)*
  - `date` (`Date`) [store=True] *(L78)*
  - `invoice_date` (`Date`) [store=True] *(L83)*
  - `ref` (`Char`) [store=True, index='trigram'] *(L88)*
  - `is_storno` (`Boolean`) [compute='_compute_is_storno', store=True] *(L93)*
  - `sequence` (`Integer`) [compute='_compute_sequence', store=True] *(L99)*
  - `fiscal_position_id` (`Many2one`) *(L101)*
  - `account_id` (`Many2one` -> `account.account`) [compute='_compute_account_id', store=True, index=False, check_company=True] *(L104)*
  - `search_account_id` (`Many2one` -> `account.account`) [store=False] *(L119)*
- **Key Lifecycle / Hook Methods:**
  - `def _prepare_create_values(self, vals_list)` *(L2109)*
  - `def _prepare_move_line_residual_amounts(self, aml_values, counterpart_currency, shadowed_aml_values, other_aml_values)` (`@api.model`) *(L2524)* — Prepare the available residual amounts for each currency.
  - `def _prepare_reconciliation_single_partial(self, debit_values, credit_values, shadowed_aml_values)` (`@api.model`) *(L2599)* — Prepare the values to create an account.partial.reconcile later when reconciling the dictionaries passed
  - `def _prepare_reconciliation_amls(self, values_list, shadowed_aml_values)` (`@api.model`) *(L2912)* — Prepare the partials on the current journal items to perform the reconciliation.
  - `def _prepare_reconciliation_plan(self, plan, amls_values_map, shadowed_aml_values)` (`@api.model`) *(L2979)* — Perform virtually the reconciliation of the plan passed as parameter.
  - `def _prepare_exchange_difference_move_vals(self, amounts_list, company, exchange_date, **kwargs)` *(L3364)* — Prepare values to create later the exchange difference journal entry.
  - `def _prepare_analytic_lines(self)` *(L3615)*
  - `def _prepare_analytic_distribution_line(self, distribution, account_ids, distribution_on_each_plan)` *(L3630)* — Prepare the values used to create() an account.analytic.line upon validation of an account.move.line having
  - `def _prepare_edi_vals_to_export(self)` *(L3902)* — The purpose of this helper is the same as '_prepare_edi_vals_to_export' but for a single invoice line.

### `account.move.line` in `account` (`addons/account/models/account_move_line_tax_details.py:7` — `class AccountMoveLine`)

### `account.move` in `account` (`addons/account/models/account_payment.py:1327` — `class AccountMove`)
- **Key Relational / Indexed / Computed Fields:**
  - `payment_ids` (`One2many` -> `account.payment`) *(L1330)*

## 3. Unified `ir.access` Rules in Domain

| Addon | Rule ID | Model | Group | Operation | Domain |
| --- | --- | --- | --- | --- | --- |
| `sale` | `account_invoice_rule_see_personal` | `account.move` | `sales_team.group_sale_salesman` | `r` | `[('move_type', 'in', ('out_invoice', 'out_refund')), '\|', ('invoice_user_id', '=', user.id), ('invoice_user_id', '=', False)]` |
| `sale` | `account_invoice_rule_see_all` | `account.move` | `sales_team.group_sale_salesman_all_leads` | `r` | `[('move_type', 'in', ('out_invoice', 'out_refund'))]` |
| `sale` | `base_user_account_move_line_rule` | `account.move.line` | `sales_team.group_sale_salesman` | `r` | `[('move_id', 'access', 'read')]` |
| `sale` | `sale_order_rule_portal` | `sale.order` | `base.group_portal` | `r` | `[('partner_id','child_of',[user.commercial_partner_id.id])]` |
| `sale` | `sale_order_account_readonly_rule` | `sale.order` | `account.group_account_readonly` | `r` | `` |
| `sale` | `sale_order_invoicing_rule` | `sale.order` | `account.group_account_invoice` | `ru` | `` |
| `sale` | `sale_order_personal_rule` | `sale.order` | `sales_team.group_sale_salesman` | `cru` | `['\|',('user_id','=',user.id),('user_id','=',False)]` |
| `sale` | `sale_order_see_all` | `sale.order` | `sales_team.group_sale_salesman_all_leads` | `cru` | `` |
| `sale` | `sale_order_see_all_1` | `sale.order` | `sales_team.group_sale_manager` | `crud` | `` |
| `sale` | `sale_order_comp_rule` | `sale.order` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `sale` | `sale_order_line_rule_portal` | `sale.order.line` | `base.group_portal` | `r` | `[('order_id', 'access', 'read')]` |
| `sale` | `sale_order_line_account_readonly_rule` | `sale.order.line` | `account.group_account_readonly` | `r` | `` |
| `sale` | `sale_order_line_invoicing_rule` | `sale.order.line` | `account.group_account_invoice` | `ru` | `` |
| `sale` | `sale_order_line_personal_rule` | `sale.order.line` | `sales_team.group_sale_salesman` | `crud` | `['\|',('salesman_id','=',user.id),('salesman_id','=',False)]` |
| `sale` | `sale_order_line_see_all` | `sale.order.line` | `sales_team.group_sale_salesman_all_leads` | `crud` | `` |
| `sale` | `sale_order_line_comp_rule` | `sale.order.line` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `sale_stock` | `access_stock_picking_salesman` | `stock.picking` | `sales_team.group_sale_salesman` | `cru` | `` |
| `sale_stock` | `access_stock_picking_sales` | `stock.picking` | `sales_team.group_sale_manager` | `crud` | `` |
| `sale_stock` | `stock_picking_rule_portal` | `stock.picking` | `base.group_portal` | `r` | `['\|', ('partner_id', '=', user.partner_id.id), ('sale_id.partner_id', '=', user.partner_id.id)]` |
| `sale_stock` | `access_stock_move_salesman` | `stock.move` | `sales_team.group_sale_salesman` | `cru` | `` |
| `sale_stock` | `access_stock_move_manager` | `stock.move` | `sales_team.group_sale_manager` | `crud` | `` |
| `sale_stock` | `sale_order_stock_rule` | `sale.order` | `stock.group_stock_user` | `ru` | `` |
| `sale_stock` | `sale_order_line_rule_stock_user` | `sale.order.line` | `stock.group_stock_user` | `ru` | `` |
| `sale_stock` | `access_stock_rule_salemanager` | `stock.rule` | `sales_team.group_sale_manager` | `crud` | `` |
| `sale_stock` | `access_stock_rule` | `stock.rule` | `sales_team.group_sale_salesman` | `r` | `` |
| `stock` | `access_stock_picking_user` | `stock.picking` | `stock.group_stock_user` | `crud` | `` |
| `stock` | `stock_picking_rule` | `stock.picking` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `stock` | `access_stock_move_manager` | `stock.move` | `stock.group_stock_manager` | `crud` | `` |
| `stock` | `access_stock_move_user` | `stock.move` | `stock.group_stock_user` | `cru` | `` |
| `stock` | `stock_move_rule` | `stock.move` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `stock` | `access_stock_rule_stock_manager` | `stock.rule` | `stock.group_stock_manager` | `crud` | `` |
| `stock` | `access_stock_rule_internal` | `stock.rule` | `base.group_user` | `r` | `` |
| `stock` | `product_pulled_flow_comp_rule` | `stock.rule` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |
| `stock` | `access_stock_move_line_all` | `stock.move.line` | `base.group_user` | `crud` | `` |
| `stock` | `stock_move_line_rule` | `stock.move.line` | `(global)` | `crud` | `[('company_id', 'in', company_ids + [False])]` |
| `account` | `account_move_line_rule_group_readonly` | `account.move.line` | `account.group_account_readonly` | `r` | `` |
| `account` | `account_move_line_see_all` | `account.move.line` | `account.group_account_invoice` | `crud` | `` |
| `account` | `account_invoice_line_rule_portal` | `account.move.line` | `base.group_portal` | `r` | `[('parent_state', 'not in', ('cancel', 'draft')), ('move_id.move_type', 'in', ('out_invoice', 'out_refund', 'in_invoice', 'in_refund')), ('move_id.partner_id','child_of',[user.commercial_partner_id.id])]` |
| `account` | `account_move_line_comp_rule` | `account.move.line` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |
| `account` | `account_move_rule_group_readonly` | `account.move` | `account.group_account_readonly` | `r` | `` |

## 4. Reference CE Test Suites

- `addons/sale/tests/test_access_rights.py`
- `addons/sale/tests/test_accrued_sale_orders.py`
- `addons/sale/tests/test_analytic_to_sale_to_invoice.py`
- `addons/sale/tests/test_common.py`
- `addons/sale/tests/test_controllers.py`
- `addons/sale/tests/test_credit_limit.py`
- `addons/sale/tests/test_import_files.py`
- `addons/sale/tests/test_ir_config_parameter.py`
- `addons/sale/tests/test_onchange.py`
- `addons/sale/tests/test_payment_flow.py`
- `addons/sale/tests/test_product_attribute_value.py`
- `addons/sale/tests/test_product_catalog.py`
- `addons/sale/tests/test_product_configurator_data.py`
- `addons/sale/tests/test_sale_combo_configurator.py`
- `addons/sale/tests/test_sale_combo_multicurrency.py`
- `addons/sale/tests/test_sale_downpayment_fiscal_position.py`
- `addons/sale/tests/test_sale_early_payment_discount.py`
- `addons/sale/tests/test_sale_flow.py`
- `addons/sale/tests/test_sale_order.py`
- `addons/sale/tests/test_sale_order_line.py`
- `addons/sale/tests/test_sale_order_onchange_combo.py`
- `addons/sale/tests/test_sale_order_product_catalog.py`
- `addons/sale/tests/test_sale_order_tax_mode.py`
- `addons/sale/tests/test_sale_order_ui.py`
- `addons/sale/tests/test_sale_prices.py`
- `addons/sale/tests/test_sale_product_attribute_value_config.py`
- `addons/sale/tests/test_sale_product_template.py`
- `addons/sale/tests/test_sale_refund.py`
- `addons/sale/tests/test_sale_report.py`
- `addons/sale/tests/test_sale_sections.py`
- `addons/sale/tests/test_sale_to_invoice.py`
- `addons/sale/tests/test_taxes_downpayment.py`
- `addons/sale/tests/test_taxes_global_discount.py`
- `addons/sale/tests/test_taxes_tax_totals_summary.py`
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
- `addons/account/tests/test_account_account.py`
- `addons/account/tests/test_account_analytic.py`
- `addons/account/tests/test_account_bank_statement.py`
- `addons/account/tests/test_account_bill_deductibility.py`
- `addons/account/tests/test_account_inalterable_hash.py`
- `addons/account/tests/test_account_incoming_supplier_invoice.py`
- `addons/account/tests/test_account_invoice_report.py`
- `addons/account/tests/test_account_journal.py`
- `addons/account/tests/test_account_journal_dashboard.py`
- `addons/account/tests/test_account_journal_dashboard_common.py`
- `addons/account/tests/test_account_lock_exception.py`
- `addons/account/tests/test_account_merge_wizard.py`
- `addons/account/tests/test_account_move_attachment.py`
- `addons/account/tests/test_account_move_date_algorithm.py`
- `addons/account/tests/test_account_move_duplicate.py`
- `addons/account/tests/test_account_move_entry.py`
- `addons/account/tests/test_account_move_import_template.py`
- `addons/account/tests/test_account_move_in_invoice.py`
- `addons/account/tests/test_account_move_in_refund.py`
- `addons/account/tests/test_account_move_line_mapping.py`
- `addons/account/tests/test_account_move_line_tax_details.py`
- `addons/account/tests/test_account_move_out_invoice.py`
- `addons/account/tests/test_account_move_out_refund.py`
- `addons/account/tests/test_account_move_payments_widget.py`
- `addons/account/tests/test_account_move_reconcile.py`
- `addons/account/tests/test_account_move_send.py`
- `addons/account/tests/test_account_move_tax_mode.py`
- `addons/account/tests/test_account_partner.py`
- `addons/account/tests/test_account_payment.py`
- `addons/account/tests/test_account_payment_duplicate.py`
- `addons/account/tests/test_account_payment_items.py`
- `addons/account/tests/test_account_payment_method_line.py`
- `addons/account/tests/test_account_payment_register.py`
- `addons/account/tests/test_account_report.py`
- `addons/account/tests/test_account_section_and_subsection.py`
- `addons/account/tests/test_account_tax.py`
- `addons/account/tests/test_account_to_check.py`
- `addons/account/tests/test_audit_trail.py`
- `addons/account/tests/test_base_document_layout.py`
- `addons/account/tests/test_chart_template.py`
- `addons/account/tests/test_company_branch.py`
- `addons/account/tests/test_dict_to_xml.py`
- `addons/account/tests/test_digest.py`
- `addons/account/tests/test_download_docs.py`
- `addons/account/tests/test_early_payment_discount.py`
- `addons/account/tests/test_fiscal_position.py`
- `addons/account/tests/test_invoice_taxes.py`
- `addons/account/tests/test_ir_actions_report.py`
- `addons/account/tests/test_kpi_provider.py`
- `addons/account/tests/test_l10n.py`
- `addons/account/tests/test_mail_activity.py`
- `addons/account/tests/test_mail_tracking_value.py`
- `addons/account/tests/test_multivat.py`
- `addons/account/tests/test_partner_identifiers.py`
- `addons/account/tests/test_partner_matching.py`
- `addons/account/tests/test_payment_receipt.py`
- `addons/account/tests/test_payment_term.py`
- `addons/account/tests/test_portal_additional_identifiers.py`
- `addons/account/tests/test_portal_attachment.py`
- `addons/account/tests/test_portal_invoice.py`
- `addons/account/tests/test_product.py`
- `addons/account/tests/test_product_catalog.py`
- `addons/account/tests/test_res_partner_bank.py`
- `addons/account/tests/test_res_partner_merge.py`
- `addons/account/tests/test_sequence_mixin.py`
- `addons/account/tests/test_setup_wizard.py`
- `addons/account/tests/test_structured_reference.py`
- `addons/account/tests/test_tax.py`
- `addons/account/tests/test_tax_report.py`
- `addons/account/tests/test_taxes_base_lines_tax_details.py`
- `addons/account/tests/test_taxes_computation.py`
- `addons/account/tests/test_taxes_dispatching_base_lines.py`
- `addons/account/tests/test_taxes_downpayment.py`
- `addons/account/tests/test_taxes_global_discount.py`
- `addons/account/tests/test_taxes_tax_totals_summary.py`
- `addons/account/tests/test_tour.py`
- `addons/account/tests/test_transfer_wizard.py`
- `addons/account/tests/test_unexpected_invoice.py`
