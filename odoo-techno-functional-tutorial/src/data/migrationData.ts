import { MigrationItem } from '../types/curriculum';

export const MIGRATION_ITEMS: MigrationItem[] = [
  {
    id: 'ir-access',
    category: 'Security',
    legacyTitle: 'ir.model.access.csv + ir.rule XML',
    v20Title: 'Unified ir.access (ir.access.csv / XML)',
    summary:
      'Combines model-level ACLs and record-level domains into one unified model using compact operation codes (r, ru, cru, crud) instead of 4 boolean columns. Empty group_id defines a global restriction.',
    impactLevel: 'Breaking',
    legacyFile: 'security/ir.model.access.csv + security/rules.xml (<= v19)',
    legacyLanguage: 'csv',
    legacyCode: `# security/ir.model.access.csv
id,name,model_id:id,group_id:id,perm_read,perm_write,perm_create,perm_unlink
access_contract_user,contract.user,model_custom_contract,sales_team.group_sale_salesman,1,1,1,0
access_contract_mgr,contract.mgr,model_custom_contract,sales_team.group_sale_manager,1,1,1,1

<!-- Plus a SEPARATE XML file for record rules! -->
<record id="rule_contract_company" model="ir.rule">
    <field name="name">Contract Multi-Company</field>
    <field name="model_id" ref="model_custom_contract"/>
    <field name="domain_force">[('company_id', 'in', company_ids)]</field>
</record>`,
    v20File: 'security/ir.access.csv (Odoo 20.0 CE Native)',
    v20Language: 'csv',
    v20Code: `id,name,model_id,group_id/id,operation,domain
access_contract_global_mc,Contract multi-company restriction,custom.contract,,crud,"['|', ('company_id', '=', False), ('company_id', 'in', company_ids)]"
access_contract_sales_user,Contract sales user,custom.contract,sales_team.group_sale_salesman,cru,"[('user_id', '=', user.id)]"
access_contract_sales_mgr,Contract sales manager,custom.contract,sales_team.group_sale_manager,crud,`,
    migrationChecklist: [
      'Merge legacy ir.model.access.csv and ir.rule XML definitions into security/ir.access.csv (no :id on model_id; dot-separated model name directly).',
      'Convert the 4 boolean columns (perm_read/write/create/unlink) into compact operation strings (r, ru, cru, crud).',
      'Ensure at most one ir.access record per (model, group) pair; leave group_id empty specifically for global AND restrictions such as multi-company isolation.',
      'Verify every non-admin role in TransactionCase using .with_user(non_admin).',
    ],
    verifyCommand:
      'odoo-bin -d odoo20_dev -u my_module --test-tags /my_module:TestSecurity --stop-after-init',
    relatedGenerator: 'ir-access',
  },
  {
    id: 'chatter-tracking',
    category: 'Chatter & Audit',
    legacyTitle: 'Stored mail.tracking.value Rows',
    v20Title: 'On-the-Fly In-Body Chatter Tracking',
    summary:
      'Odoo 20 computes chatter field diffs dynamically inside message bodies rather than storing millions of mail.tracking.value rows by default. BI reports needing SQL access must enable the optional stored-values module.',
    impactLevel: 'Architecture Shift',
    legacyFile: 'reports/legacy_audit_query.py (<= v19)',
    legacyLanguage: 'python',
    legacyCode: `# Legacy BI / Audit script directly querying mail.tracking.value
tracks = self.env["mail.tracking.value"].search([
    ("mail_message_id.model", "=", "sale.order"),
    ("field_id.name", "=", "state"),
    ("new_value_char", "=", "Sales Order"),
])
# In Odoo 20 default installs, mail.tracking.value rows are NOT populated!`,
    v20File: 'reports/v20_audit_pattern.py (Odoo 20.0 Native)',
    v20Language: 'python',
    v20Code: `# Option A: Query structured audit trail via dedicated business fields or chatter API
orders = self.env["sale.order"].search([
    ("state", "=", "sale"),
    ("date_order", ">=", "2026-01-01"),
])

# Option B: If external SQL BI dashboards strictly require stored tracking rows:
# 1. Install Odoo 20's optional stored tracking values module in __manifest__.py
# 2. Or log explicit structured transition timestamps on an audit model:
class SaleStateAudit(models.Model):
    _name = "custom.sale.state.audit"
    _description = "Explicit State Audit Log"

    order_id = fields.Many2one("sale.order", required=True, index=True)
    old_state = fields.Char(required=True)
    new_state = fields.Char(required=True)
    changed_by = fields.Many2one("res.users", default=lambda self: self.env.user)`,
    migrationChecklist: [
      'Audit all custom reports, SQL views, and automated actions referencing mail.tracking.value.',
      'For compliance/BI dashboards that rely on relational SQL queries over field history, install the optional stored-tracking-values module or create a lean indexed audit table.',
      'Avoid parsing HTML message bodies with regex to reconstruct field changes.',
    ],
    verifyCommand:
      'grep -rn "mail.tracking.value" custom_addons/',
  },
  {
    id: 'json2-api',
    category: 'External API',
    legacyTitle: 'XML-RPC / JSON-RPC (common, object, db)',
    v20Title: 'JSON-2 External API',
    summary:
      'The legacy db RPC service is removed in Odoo 20, and common/object XML-RPC endpoints are deprecated. Migrate integrations to the modern JSON-2 API using API-key Bearer authentication.',
    impactLevel: 'Breaking',
    legacyFile: 'integrations/legacy_xmlrpc.py (<= v19)',
    legacyLanguage: 'python',
    legacyCode: `import xmlrpc.client

# Legacy XML-RPC (db removed in v20; common/object deprecated)
common = xmlrpc.client.ServerProxy(f"{URL}/xmlrpc/2/common")
uid = common.authenticate(DB, USERNAME, API_KEY, {})
models = xmlrpc.client.ServerProxy(f"{URL}/xmlrpc/2/object")

orders = models.execute_kw(
    DB, uid, API_KEY,
    "sale.order", "search_read",
    [[["state", "=", "sale"]]],
    {"fields": ["name", "amount_total"], "limit": 20},
)`,
    v20File: 'integrations/odoo20_json2_client.py (Odoo 20.0 Native)',
    v20Language: 'python',
    v20Code: `import requests

# Odoo 20 JSON-2 External API (clean REST/JSON semantics + Bearer API key)
headers = {
    "Authorization": f"Bearer {API_KEY}",
    "X-Odoo-Database": DB,
    "Content-Type": "application/json",
}

response = requests.post(
    f"{URL}/json/2/sale.order/search_read",
    headers=headers,
    json={
        "domain": [["state", "=", "sale"]],
        "fields": ["name", "amount_total", "partner_id"],
        "limit": 20,
    },
    timeout=15,
)
response.raise_for_status()
orders = response.json()`,
    migrationChecklist: [
      'Remove all calls to /xmlrpc/2/db (completely removed in Odoo 20); manage databases via CLI or platform tooling.',
      'Replace xmlrpc.client / /jsonrpc common+object wrappers with HTTP POST calls to /json/2/<model>/<method>.',
      'Authenticate with scoped user API keys via Authorization: Bearer <API_KEY> and X-Odoo-Database header.',
      'Ensure integration users are scoped with tight Odoo 20 ir.access rules instead of Admin privileges.',
    ],
    verifyCommand:
      'curl -sS -X POST "$ODOO_URL/json/2/res.partner/search_read" -H "Authorization: Bearer $API_KEY" -H "X-Odoo-Database: $ODOO_DB" -H "Content-Type: application/json" -d \'{"domain": [], "fields": ["name"], "limit": 5}\'',
  },
  {
    id: 'material-symbols',
    category: 'UI & Icons',
    legacyTitle: 'Font Awesome (fa-* classes)',
    v20Title: 'Material Symbols Iconography',
    summary:
      'Odoo 20 standardizes on Material Symbols across backend views, stat buttons, and Owl components, replacing legacy Font Awesome fa-* icon classes.',
    impactLevel: 'Deprecation',
    legacyFile: 'views/legacy_stat_button.xml (<= v19)',
    legacyLanguage: 'xml',
    legacyCode: `<!-- Legacy Font Awesome icon attributes & inline <i> tags -->
<button name="action_open_deliveries" type="object" class="oe_stat_button" icon="fa-truck">
    <field name="delivery_count" widget="statinfo" string="Deliveries"/>
</button>

<!-- Inside Owl QWeb template -->
<button class="btn btn-secondary" t-on-click="onRefresh">
    <i class="fa fa-refresh me-1"/> Sync Now
</button>`,
    v20File: 'views/v20_material_symbols.xml (Odoo 20.0 CE Native)',
    v20Language: 'xml',
    v20Code: `<!-- Odoo 20 Material Symbols in Form View Stat Buttons & Owl Templates -->
<button name="action_open_deliveries" type="object" class="oe_stat_button" icon="oi-truck">
    <field name="delivery_count" widget="statinfo" string="Deliveries"/>
</button>

<!-- Inside Owl QWeb template (verified in odoo/upgrade_code/19.5-00-material-symbols-icons.py) -->
<button class="btn btn-secondary d-inline-flex align-items-center gap-1" t-on-click="onRefresh">
    <i class="oi" data-icon="sync" aria-hidden="true"/>
    <span>Sync Now</span>
</button>`,
    migrationChecklist: [
      'Run or mirror odoo/upgrade_code/19.5-00-material-symbols-icons.py across XML views and Owl templates.',
      'Convert <i class="fa fa-*"/> tags to <i class="oi" data-icon="..."/> using material_symbols_icons_mapping.py.',
      'Always include aria-hidden="true" on decorative icons inside labeled buttons for accessibility.',
    ],
    verifyCommand:
      'grep -rnE "fa-[a-z0-9-]+" custom_addons/',
    relatedGenerator: 'xpath',
  },
  {
    id: 'ai-skills-mcp',
    category: 'AI & MCP',
    legacyTitle: 'Isolated AI Topics',
    v20Title: 'AI Agents, Skills & MCP Integration',
    summary:
      'Odoo 20 evolves isolated AI topics into composable AI Agents and Skills capable of safely creating or updating records via server actions or external Model Context Protocol (MCP) clients strictly bounded by ir.access.',
    impactLevel: 'Architecture Shift',
    legacyFile: 'data/legacy_ai_topic.xml (v19)',
    legacyLanguage: 'xml',
    legacyCode: `<!-- Legacy isolated prompt topic with no structured tool/MCP execution guardrails -->
<record id="legacy_topic_order_help" model="ai.topic">
    <field name="name">Order Help</field>
    <field name="instructions">Answer questions about sales orders.</field>
</record>`,
    v20File: 'models/v20_ai_skill_action.py (Odoo 20.0 Native)',
    v20Language: 'python',
    v20Code: `from odoo import _, api, models
from odoo.exceptions import UserError


class SaleOrder(models.Model):
    _inherit = "sale.order"

    def action_skill_flag_expedite(self, reason):
        """
        Exposed to an Odoo 20 AI Skill / MCP tool server.
        CRITICAL: Never use .sudo() here—always execute under the invoking
        user's unified ir.access permissions and validate inputs strictly.
        """
        self.ensure_one()
        # Explicitly verify Odoo 20 ir.access write permission for caller
        self.check_access("write")
        if self.state not in ("draft", "sent", "sale"):
            raise UserError(_("Only open quotations or sales orders can be expedited."))

        clean_reason = (reason or "").strip()[:240]
        if not clean_reason:
            raise UserError(_("An expedite reason is required."))

        self.write({"x_priority_tier": "vip"})
        self.message_post(body=_("Expedite requested via AI Skill: %s", clean_reason))
        return {"order": self.name, "priority": self.x_priority_tier}`,
    migrationChecklist: [
      'Convert legacy isolated AI Topics into structured Odoo 20 Skills attached to an Agent with explicit allowed tools.',
      'Enforce self.check_access("write") and avoid .sudo() inside skill-callable methods so MCP and AI Agents respect unified ir.access rules.',
      'Validate and sanitize all tool arguments (string lengths, allowed states, numeric bounds) before mutating ERP records.',
    ],
    verifyCommand:
      'odoo-bin -d odoo20_dev -u custom_ai_skills --test-tags /custom_ai_skills --stop-after-init',
  },
  {
    id: 'valuation-layer-removed',
    category: 'Inventory Valuation',
    legacyTitle: 'stock.valuation.layer + _create_out_svl()',
    v20Title: 'Move-Level Valuation + product.value',
    summary:
      'Odoo 20.0 CE removes stock.valuation.layer. Move values live directly on stock.move (value, remaining_qty, _set_value()) while manual cost/value adjustment history lives on product.value.',
    impactLevel: 'Breaking',
    legacyFile: 'models/legacy_valuation_report.py (<= v19)',
    legacyLanguage: 'python',
    legacyCode: `layers = self.env["stock.valuation.layer"].search([
    ("product_id", "=", product.id),
    ("company_id", "=", self.env.company.id),
])
total_value = sum(layers.mapped("value"))`,
    v20File: 'models/v20_valuation_report.py (Odoo 20.0 CE Native)',
    v20Language: 'python',
    v20Code: `grouped = self.env["stock.move"]._read_group(
    domain=[("product_id", "=", product.id), ("state", "=", "done")],
    groupby=["product_id"],
    aggregates=["value:sum", "remaining_qty:sum"],
)
# Manual cost/value history lives on self.env["product.value"]`,
    migrationChecklist: [
      'Remove all registry lookups and ir.access rows referencing stock.valuation.layer.',
      'Aggregate stock.move.value and remaining_qty in PostgreSQL using _read_group().',
      'Query product.value (addons/stock_account/models/product_value.py) for manual cost/value overrides.',
    ],
    verifyCommand:
      'odoo-bin -d odoo20_dev -u custom_warehouse_valuation --test-tags /custom_warehouse_valuation --stop-after-init',
  },
  {
    id: 'search-date-filters',
    category: 'Views & Search',
    legacyTitle: 'start_month / end_month / start_year / end_year on <filter>',
    v20Title: 'Clean <filter date="..."/> Without Range Attributes',
    summary:
      'Odoo 20 drops start_month, end_month, start_year, and end_year attributes from date search filters—they fail RelaxNG view validation.',
    impactLevel: 'Breaking',
    legacyFile: 'views/legacy_search.xml (<= v19)',
    legacyLanguage: 'xml',
    legacyCode: `<!-- Fails Odoo 20.0 RNG view validation! -->
<filter name="filter_date" date="date_order"
        start_month="-2" end_month="0" start_year="-1" end_year="0"/>`,
    v20File: 'views/v20_search.xml (Odoo 20.0 CE Native)',
    v20Language: 'xml',
    v20Code: `<!-- Verified in odoo/upgrade_code/20.0-00-search-date-filters.py -->
<filter name="filter_date" date="date_order"/>`,
    migrationChecklist: [
      'Remove start_month, end_month, start_year, and end_year attributes from every <filter> node in XML search views.',
      'Use odoo/upgrade_code/20.0-00-search-date-filters.py to strip them automatically across custom addons.',
    ],
    verifyCommand:
      'grep -rnE "start_month|end_month|start_year|end_year" custom_addons/',
  },
  {
    id: 'ormcache-transaction',
    category: 'ORM Cache',
    legacyTitle: 'registry.clear_cache()',
    v20Title: 'transaction.invalidate_ormcache()',
    summary:
      'Odoo 20 replaces registry.clear_cache() calls with transaction-scoped cache invalidation via invalidate_ormcache().',
    impactLevel: 'Deprecation',
    legacyFile: 'models/legacy_cache.py (<= v19)',
    legacyLanguage: 'python',
    legacyCode: `self.env.registry.clear_cache()`,
    v20File: 'models/v20_cache.py (Odoo 20.0 CE Native)',
    v20Language: 'python',
    v20Code: `# Verified in odoo/upgrade_code/19.4-00-ormcache-on-transaction.py
self.env.transaction.invalidate_ormcache()`,
    migrationChecklist: [
      'Replace registry.clear_cache() with self.env.transaction.invalidate_ormcache() (or invalidate_ormcache("stable") for ir.access-style stable caches).',
    ],
    verifyCommand:
      'grep -rn "clear_cache" custom_addons/',
  },
  {
    id: 'stock-scrap-unified',
    category: 'Inventory & Scrap',
    legacyTitle: 'Standalone stock.scrap Model',
    v20Title: 'Unified Scrap on stock.move (is_scrap=True)',
    summary:
      'Odoo 20.0 CE removes the standalone stock.scrap model and unifies scrap directly onto stock.move with is_scrap=True, action_scrap(), and stock.scrap.reason.tag.',
    impactLevel: 'Breaking',
    legacyFile: 'models/legacy_scrap.py (<= v19)',
    legacyLanguage: 'python',
    legacyCode: `scrap = self.env["stock.scrap"].create({
    "product_id": product.id,
    "scrap_qty": 1.0,
})
scrap.action_validate()`,
    v20File: 'models/v20_scrap.py (Odoo 20.0 CE Native)',
    v20Language: 'python',
    v20Code: `# Verified in addons/stock/models/stock_move.py:3009
move = self.env["stock.move"].create({
    "product_id": product.id,
    "quantity": 1.0,
    "is_scrap": True,
    "scrap_reason_tag_ids": [(4, reason_tag.id)],
})
move.action_scrap()`,
    migrationChecklist: [
      'Replace self.env["stock.scrap"] references with stock.move filtered on ("is_scrap", "=", True).',
      'Remember stock.picking.move_ids excludes scrap moves by domain—search stock.move directly when reporting scrap.',
    ],
    verifyCommand:
      'odoo-bin -d odoo20_dev -u custom_returns_scrap_v20 --test-tags /custom_returns_scrap_v20 --stop-after-init',
  },
  {
    id: 'owl3-upgrade',
    category: 'Frontend (Owl 3)',
    legacyTitle: 'Owl 2 Component & Lifecycle Hooks',
    v20Title: 'Owl 3 Migration (odoo/upgrade_code/owl3-migration.py)',
    summary:
      'Odoo 20 upgrades the frontend framework to Owl 3. Use Odoo’s official owl3-migration.py codemod to migrate JS imports, template expressions, and lifecycle hooks.',
    impactLevel: 'Architecture Shift',
    legacyFile: 'static/src/components/legacy_widget.js (Owl 2)',
    legacyLanguage: 'js',
    legacyCode: `// Check custom Owl 2 components before deploying to Odoo 20
// e.g., deprecated template/hook syntax flagged by owl3-migration.py`,
    v20File: 'static/src/components/v20_widget.js (Owl 3)',
    v20Language: 'js',
    v20Code: `# Run Odoo 20's official codemod from odoo-20.0-ref:
# python3 -m odoo.cli.upgrade_code --addons-path custom_addons --script owl3-migration`,
    migrationChecklist: [
      'Run odoo/upgrade_code/owl3-migration.py against custom static/src JS and XML templates.',
      'Review any dynamic renderToString / renderAt templates manually after running the codemod.',
    ],
    verifyCommand:
      'python3 -m odoo.cli.upgrade_code --addons-path custom_addons --from 19.0 --to 20.0 --dry-run',
  },
];
