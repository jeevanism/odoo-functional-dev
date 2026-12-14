# Odoo 20.0 CE Domain Dossier: High-SKU Catalogs, Pricelists & Search Performance

> **Business Scenario:** A distributor with 50,000+ SKUs needs sub-second order-entry search, sparse barcode indexing, and batch pricelist evaluation without O(N) Python loops.
> **Overlapping CE Addons:** `product, sale`
> **Target Models:** `product.template, product.product, product.category, product.pricelist, product.pricelist.item, sale.order.line`

## 1. End-to-End Flow Hooks (Verified in `odoo-20.0-ref`)

### 1. Substring Catalog Search (index='trigram') (`product.template._search_display_name()`)
- **Business Action:** Types a partial product name into a Many2one dropdown on a 50,000-SKU Sales Order.
- **Business State:** Odoo evaluates name ilike '%term%' using PostgreSQL pg_trgm GIN/GiST index instead of sequential table scans.
- **Primary Source:** `addons/product/models/product_template.py:975` — `def _search_display_name(self, operator, value)`
- **Bridge Hook:** `_compute_display_name()` at `addons/product/models/product_template.py:960`
- **Tables Touched:** `product_template, product_product`

### 2. Evaluate Pricelist Rules & Discounts (`product.pricelist._compute_price_rule()`)
- **Business Action:** Selects a customer pricelist and adds product lines to a Sales Order.
- **Business State:** Resolves matching product.pricelist.item rules across product, variant, category, and min_quantity tiers.
- **Primary Source:** `addons/product/models/product_pricelist.py:159` — `def _compute_price_rule(self, products, quantity, *, currency, uom, date, compute_price, **kwargs)`
- **Bridge Hook:** `_compute_price_rule_multi()` at `addons/product/models/product_pricelist.py:360`
- **Tables Touched:** `product_pricelist_item, sale_order_line`

## 2. Model Inheritance & Extension Points

### `product.category` in `product` (`addons/product/models/product_category.py:10` — `class ProductCategory`)
- **Key Relational / Indexed / Computed Fields:**
  - `name` (`Char`) [index='trigram'] *(L22)*
  - `complete_name` (`Char`) [compute='_compute_complete_name'] *(L23)*
  - `parent_id` (`Many2one` -> `product.category`) [index=True] *(L31)*
  - `parent_path` (`Char`) [index=True] *(L32)*
  - `child_id` (`One2many` -> `product.category`) *(L33)*
  - `product_count` (`Integer`) [compute='_compute_product_count'] *(L34)*
  - `company_id` (`Many2one` -> `res.company`) *(L38)*
- **Key Lifecycle / Hook Methods:**
  - `def _search_complete_name(self, operator, value)` *(L70)*
  - `def _compute_display_name(self)` (`@api.depends_context('hierarchical_naming')`) *(L93)*

### `product.pricelist` in `product` (`addons/product/models/product_pricelist.py:10` — `class ProductPricelist`)
- **Key Relational / Indexed / Computed Fields:**
  - `currency_id` (`Many2one` -> `res.currency`) *(L34)*
  - `company_id` (`Many2one` -> `res.company`) *(L41)*
  - `country_group_ids` (`Many2many` -> `res.country.group`) *(L47)*
  - `item_ids` (`One2many` -> `product.pricelist.item`) *(L56)*
- **Key Lifecycle / Hook Methods:**
  - `def _compute_display_name(self)` (`@api.depends('currency_id')`) *(L65)*
  - `def _get_product_price(self, product, *args, **kwargs)` *(L102)* — Compute the pricelist price for the specified product, qty & uom.
  - `def _get_product_price_rule(self, product, *args, **kwargs)` *(L121)* — Compute the pricelist price & rule for the specified product, qty & uom.
  - `def _compute_price_rule(self, products, quantity, *, currency, uom, date, compute_price, **kwargs)` *(L159)* — Low-level method - Mono pricelist, multi products.
  - `def _compute_price_rule_multi(self, products, quantity, uom, date, **kwargs)` *(L360)* — Low-level method - Multi pricelist, multi products

### `product.pricelist.item` in `product` (`addons/product/models/product_pricelist_item.py:9` — `class ProductPricelistItem`)
- **Key Relational / Indexed / Computed Fields:**
  - `pricelist_id` (`Many2one` -> `product.pricelist`) [index=True] *(L20)*
  - `is_pricelist_required` (`Boolean`) [compute='_compute_is_pricelist_required'] *(L30)*
  - `company_id` (`Many2one` -> `res.company`) [compute='_compute_company_id', store=True] *(L32)*
  - `currency_id` (`Many2one` -> `res.currency`) [compute='_compute_currency_id', store=True] *(L33)*
  - `applied_on` (`Selection`) [compute='_compute_applied_on', store=True] *(L52)*
  - `categ_id` (`Many2one` -> `product.category`) [check_company=True] *(L67)*
  - `product_tmpl_id` (`Many2one` -> `product.template`) [index='btree_not_null', check_company=True] *(L75)*
  - `product_id` (`Many2one` -> `product.product`) [index='btree_not_null', check_company=True] *(L80)*
  - `uom_id` (`Many2one` -> `uom.uom`) *(L88)*
  - `allowed_uom_ids` (`Many2many` -> `uom.uom`) [compute='_compute_allowed_uom_ids'] *(L89)*
  - `base_pricelist_id` (`Many2one` -> `product.pricelist`) [check_company=True] *(L105)*
  - `compute_price` (`Selection`) [index=True] *(L107)*
  - `price_markup` (`Float`) [compute='_compute_price_markup'] *(L141)*
  - `name` (`Char`) [compute='_compute_name'] *(L158)*
  - `price` (`Char`) [compute='_compute_price_label'] *(L162)*
- **Key Lifecycle / Hook Methods:**
  - `def _compute_display_name(self)` (`@api.depends('name', 'price')`) *(L220)*
  - `def _search_is_plain_discount(self, operator, value)` *(L322)*

### `product.product` in `product` (`addons/product/models/product_product.py:15` — `class ProductProduct`)
- **Key Relational / Indexed / Computed Fields:**
  - `price_extra` (`Float`) [compute='_compute_product_price_extra'] *(L40)*
  - `lst_price` (`Float`) [compute='_compute_product_lst_price', store=True] *(L45)*
  - `default_code` (`Char`) [index=True] *(L54)*
  - `code` (`Char`) [compute='_compute_product_code'] *(L55)*
  - `partner_ref` (`Char`) [compute='_compute_partner_ref'] *(L56)*
  - `product_tmpl_id` (`Many2one` -> `product.template`) [index=True] *(L61)*
  - `barcode` (`Char`) [index='btree_not_null'] *(L64)*
  - `product_uom_ids` (`One2many` -> `product.uom`) [store=True] *(L67)*
  - `product_template_attribute_value_ids` (`Many2many` -> `product.template.attribute.value`) *(L68)*
  - `product_template_variant_value_ids` (`Many2many` -> `product.template.attribute.value`) *(L75)*
  - `import_attribute_values` (`Char`) [compute='_compute_import_attribute_values', store=False] *(L83)*
  - `combination_indices` (`Char`) [compute='_compute_combination_indices', store=True, index=True] *(L89)*
  - `is_product_variant` (`Boolean`) [compute='_compute_is_product_variant'] *(L90)*
  - `extra_uom_ids` (`Many2many` -> `uom.uom`) *(L91)*
  - `virtual_available` (`Float`) [compute='_compute_quantities'] *(L105)*
- **Key Lifecycle / Hook Methods:**
  - `def _search_is_in_catalog_order(self, operator, value)` *(L195)*
  - `def _search_virtual_available(self, operator, value)` *(L550)*
  - `def _search_incoming_qty(self, operator, value)` *(L553)*
  - `def _search_outgoing_qty(self, operator, value)` *(L556)*
  - `def _search_product_quantity(self, operator, value, field)` *(L559)*
  - `def _search_all_product_tag_ids(self, operator, operand)` *(L587)*
  - `def _compute_display_name(self)` (`@api.depends('name', 'default_code', 'product_tmpl_id', 'purchase_ok'), @api.depends_context('display_default_code', 'seller_id', 'company_id', 'partner_id', 'formatted_display_name', 'lang')`) *(L1038)*
  - `def _search_display_name(self, operator, value)` (`@api.model`) *(L1101)*
  - `def _get_product_price_context(self, combination)` *(L1328)*

### `product.template` in `product` (`addons/product/models/product_template.py:20` — `class ProductTemplate`)
- **Key Relational / Indexed / Computed Fields:**
  - `name` (`Char`) [index='trigram'] *(L65)*
  - `combo_ids` (`Many2many` -> `product.combo`) [check_company=True] *(L87)*
  - `service_tracking` (`Selection`) [compute='_compute_service_tracking', store=True] *(L92)*
  - `categ_id` (`Many2one` -> `product.category`) [index='btree_not_null', check_company=True] *(L102)*
  - `currency_id` (`Many2one` -> `res.currency`) [compute='_compute_currency_id'] *(L111)*
  - `cost_currency_id` (`Many2one` -> `res.currency`) [compute='_compute_cost_currency_id'] *(L117)*
  - `standard_price` (`Float`) [compute='_compute_standard_price'] *(L131)*
  - `is_storable` (`Boolean`) [compute='_compute_is_storable', store=True] *(L139)*
  - `qty_available` (`Float`) [compute='_compute_quantities'] *(L143)*
  - `virtual_available` (`Float`) [compute='_compute_quantities'] *(L146)*
  - `incoming_qty` (`Float`) [compute='_compute_quantities'] *(L149)*
  - `outgoing_qty` (`Float`) [compute='_compute_quantities'] *(L152)*
  - `free_qty` (`Float`) [compute='_compute_quantities'] *(L155)*
  - `volume` (`Float`) [compute='_compute_volume', store=True] *(L158)*
  - `volume_uom_name` (`Char`) [compute='_compute_volume_uom_name'] *(L160)*
- **Key Lifecycle / Hook Methods:**
  - `def _search_standard_price(self, operator, value)` *(L485)*
  - `def _search_qty_available(self, operator, value)` *(L519)*
  - `def _search_incoming_qty(self, operator, value)` *(L530)*
  - `def _search_outgoing_qty(self, operator, value)` *(L533)*
  - `def _search_virtual_available(self, operator, value)` *(L536)*
  - `def _compute_display_name(self)` (`@api.depends('name', 'default_code'), @api.depends_context('formatted_display_name', 'display_default_code')`) *(L960)*
  - `def _search_display_name(self, operator, value)` (`@api.model`) *(L975)*
  - `def _get_product_price_context(self, combination)` *(L1051)*

### `product.category` in `sale` (`addons/sale/models/product_category.py:6` — `class ProductCategory`)
- **Key Relational / Indexed / Computed Fields:**
  - `property_account_invoices_to_issue_id` (`Many2one` -> `account.account`) [check_company=True] *(L9)*
  - `property_account_invoiced_not_delivered_id` (`Many2one` -> `account.account`) [check_company=True] *(L16)*

### `product.pricelist.item` in `sale` (`addons/sale/models/product_pricelist_item.py:4` — `class ProductPricelistItem`)

### `product.product` in `sale` (`addons/sale/models/product_product.py:10` — `class ProductProduct`)
- **Key Relational / Indexed / Computed Fields:**
  - `sales_count` (`Float`) [compute='_compute_sales_count'] *(L13)*
  - `previously_bought_by_customer` (`Boolean`) [store=False] *(L15)*
- **Key Lifecycle / Hook Methods:**
  - `def _search_previously_bought_by_customer(self, operator, value)` *(L101)*

### `product.template` in `sale` (`addons/sale/models/product_template.py:11` — `class ProductTemplate`)
- **Key Relational / Indexed / Computed Fields:**
  - `service_type` (`Selection`) [compute='_compute_service_type', store=True] *(L15)*
  - `reinvoice_policy` (`Selection`) [compute='_compute_reinvoice_policy', store=True] *(L29)*
  - `visible_reinvoice_policy` (`Boolean`) [compute='_compute_visible_reinvoice_policy'] *(L39)*
  - `sales_count` (`Float`) [compute='_compute_sales_count'] *(L42)*
  - `invoice_policy` (`Selection`) [compute='_compute_invoice_policy', store=True] *(L43)*
  - `optional_product_ids` (`Many2many` -> `product.template`) [check_company=True] *(L55)*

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
  - `def _compute_display_name(self)` (`@api.depends('order_partner_id', 'order_id', 'product_id')`) *(L449)*
  - `def _search_product_template_id(self, operator, value)` *(L483)*
  - `def _get_pricelist_price(self)` *(L892)* — Compute the price given by the pricelist for the given line information.
  - `def _get_pricelist_kwargs(self)` *(L906)*
  - `def _get_product_price_context(self)` *(L914)* — Give the context for product price computation.
  - `def _get_pricelist_price_context(self)` *(L926)* — Provide the context supposed to be used for the old contextual price logic.
  - `def _get_pricelist_price_before_discount(self)` *(L940)* — Compute the price used as base for the pricelist price computation.
  - `def _search_invoice_policy(self, operator, value)` *(L1267)*
  - `def _search_deferred_revenue(self, operator, value)` *(L1638)*
  - `def _search_invoice_to_be_issued(self, operator, value)` *(L1643)*

## 3. Unified `ir.access` Rules in Domain

| Addon | Rule ID | Model | Group | Operation | Domain |
| --- | --- | --- | --- | --- | --- |
| `product` | `access_product_category_user` | `product.category` | `base.group_user` | `r` | `` |
| `product` | `access_product_category_manager` | `product.category` | `product.group_product_manager` | `crud` | `` |
| `product` | `product_category_comp_rule` | `product.category` | `(global)` | `crud` | `
            ['\|', ('company_id', '=', False), ('company_id', 'parent_of', company_ids)]
        ` |
| `product` | `access_product_template_user` | `product.template` | `base.group_user` | `r` | `` |
| `product` | `access_product_template_manager` | `product.template` | `product.group_product_manager` | `crud` | `` |
| `product` | `product_comp_rule` | `product.template` | `(global)` | `crud` | ` ['\|', ('company_id', 'parent_of', company_ids), ('company_id', '=', False)]` |
| `product` | `access_product_pricelist_user` | `product.pricelist` | `base.group_user` | `r` | `` |
| `product` | `access_product_pricelist_manager` | `product.pricelist` | `product.group_product_manager` | `crud` | `` |
| `product` | `product_pricelist_comp_rule` | `product.pricelist` | `(global)` | `crud` | ` ['\|', ('company_id', 'parent_of', company_ids), ('company_id', '=', False)]` |
| `product` | `access_product_pricelist_item_user` | `product.pricelist.item` | `base.group_user` | `r` | `` |
| `product` | `access_product_pricelist_item_manager` | `product.pricelist.item` | `product.group_product_manager` | `crud` | `` |
| `product` | `product_pricelist_item_comp_rule` | `product.pricelist.item` | `(global)` | `crud` | ` ['\|', ('company_id', 'parent_of', company_ids), ('company_id', '=', False)]` |
| `product` | `access_product_product_employee` | `product.product` | `base.group_user` | `r` | `` |
| `product` | `access_product_product_manager` | `product.product` | `product.group_product_manager` | `crud` | `` |
| `sale` | `access_product_pricelist_sale_user` | `product.pricelist` | `sales_team.group_sale_salesman` | `r` | `` |
| `sale` | `access_product_pricelist_sale_manager` | `product.pricelist` | `sales_team.group_sale_manager` | `crud` | `` |
| `sale` | `access_product_pricelist_item_sale_manager` | `product.pricelist.item` | `sales_team.group_sale_manager` | `crud` | `` |
| `sale` | `sale_order_line_rule_portal` | `sale.order.line` | `base.group_portal` | `r` | `[('order_id', 'access', 'read')]` |
| `sale` | `sale_order_line_account_readonly_rule` | `sale.order.line` | `account.group_account_readonly` | `r` | `` |
| `sale` | `sale_order_line_invoicing_rule` | `sale.order.line` | `account.group_account_invoice` | `ru` | `` |
| `sale` | `sale_order_line_personal_rule` | `sale.order.line` | `sales_team.group_sale_salesman` | `crud` | `['\|',('salesman_id','=',user.id),('salesman_id','=',False)]` |
| `sale` | `sale_order_line_see_all` | `sale.order.line` | `sales_team.group_sale_salesman_all_leads` | `crud` | `` |
| `sale` | `sale_order_line_comp_rule` | `sale.order.line` | `(global)` | `crud` | `[('company_id', 'in', company_ids)]` |

## 4. Reference CE Test Suites

- `addons/product/tests/test_barcode.py`
- `addons/product/tests/test_common.py`
- `addons/product/tests/test_import_files.py`
- `addons/product/tests/test_name.py`
- `addons/product/tests/test_pricelist.py`
- `addons/product/tests/test_pricelist_auto_creation.py`
- `addons/product/tests/test_pricelist_report.py`
- `addons/product/tests/test_product_attribute_value_config.py`
- `addons/product/tests/test_product_combo.py`
- `addons/product/tests/test_product_document.py`
- `addons/product/tests/test_product_pricelist.py`
- `addons/product/tests/test_product_rounding.py`
- `addons/product/tests/test_seller.py`
- `addons/product/tests/test_update_pav_wizard.py`
- `addons/product/tests/test_variants.py`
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
