import { TroubleshootingItem } from '../types/curriculum';

export const TROUBLESHOOTING_ITEMS: TroubleshootingItem[] = [
  {
    id: 'expected-singleton',
    errorType: 'ValueError: Expected singleton',
    signature: 'ValueError: Expected singleton: sale.order(14, 15)',
    category: 'ORM',
    frequency: 'Very Common',
    symptoms:
      'Code works fine when clicking a button on a single Form view, then crashes immediately when a user selects multiple rows in a List view and runs an Action or batch validation.',
    rootCause:
      'A field attribute (e.g., self.partner_id or self.name) or self.ensure_one() was accessed on a recordset containing 0 or 2+ records instead of iterating over self.',
    brokenCode: `def action_mark_priority(self):
    # Crashes when called on sale.order(14, 15)!
    if self.amount_total > 10000:
        self.x_priority_tier = "vip"`,
    brokenLanguage: 'python',
    fixedCode: `def action_mark_priority(self):
    # Safe for 0, 1, or 500 records
    high_value = self.filtered(lambda o: o.amount_total > 10000)
    high_value.write({"x_priority_tier": "vip"})`,
    fixedLanguage: 'python',
    debugCommand:
      'odoo-bin -d odoo20_dev --test-tags /my_module --log-level=debug',
    relatedLessonId: 'o2c-backbone',
  },
  {
    id: 'access-error-v20',
    errorType: 'odoo.exceptions.AccessError',
    signature: 'AccessError: You are not allowed to access \'Client Contract\' (custom.contract) records.',
    category: 'Security',
    frequency: 'Very Common',
    symptoms:
      'Admin users and TransactionCase tests pass without issue, but real non-admin users hit AccessError immediately upon opening a menu, saving a form, or triggering a bridge hook.',
    rootCause:
      'In Odoo 20, unified ir.access requires BOTH a matching group entry with the right compact operation code (r, ru, cru, crud) AND passing every global restriction (empty group_id, such as multi-company domain).',
    brokenCode: `# security/ir.access.csv (missing 'c', wrong model_id syntax, and wrong company domain!)
id,name,model_id:id,group_id:id,operation,domain_force
access_contract_user,Contract User,model_custom_contract,sales_team.group_sale_salesman,r,"[('company_id', '=', user.company_id.id)]"`,
    brokenLanguage: 'csv',
    fixedCode: `# security/ir.access.csv (global multi-company rule + 'cru' for sales user)
id,name,model_id,group_id/id,operation,domain
access_contract_mc,Contract Global MC,custom.contract,,crud,"['|', ('company_id', '=', False), ('company_id', 'in', company_ids)]"
access_contract_user,Contract User,custom.contract,sales_team.group_sale_salesman,cru,"[('user_id', '=', user.id)]"`,
    fixedLanguage: 'csv',
    debugCommand:
      'odoo-bin shell -d odoo20_dev -c odoo.conf  # Test: env["custom.contract"].with_user(u).check_access("write")',
    relatedLessonId: 'testing-cicd',
  },
  {
    id: 'serialization-failure',
    errorType: 'psycopg2.errors.SerializationFailure',
    signature: 'psycopg2.errors.SerializationFailure: could not serialize access due to concurrent update',
    category: 'Database',
    frequency: 'Production Critical',
    symptoms:
      'Intermittent 500 errors or slow retries under high concurrency during stock reservations, POS checkouts, or custom sequence updates.',
    rootCause:
      'Two concurrent PostgreSQL transactions attempted to update the same row (e.g., stock.quant or ir.sequence) without deterministic row-level locking, causing lock contention or AB-BA deadlocks.',
    brokenCode: `def reserve_quota(self, quants):
    # Unordered concurrent writes trigger SerializationFailure!
    for q in quants:
        q.reserved_quantity += 1`,
    brokenLanguage: 'python',
    fixedCode: `def reserve_quota(self, quants):
    # Sort deterministically by ID and acquire NOWAIT row lock first
    ordered = quants.sorted("id")
    ordered.lock_for_update()
    for q in ordered:
        q.reserved_quantity += 1`,
    fixedLanguage: 'python',
    debugCommand:
      'odoo-bin -d odoo20_dev --log-handler=odoo.sql_db:DEBUG',
    relatedLessonId: 'transactions-locking',
  },
  {
    id: 'missing-error',
    errorType: 'odoo.exceptions.MissingError',
    signature: 'MissingError: Record does not exist or has been deleted. (Record: sale.order(42,), User: 7)',
    category: 'ORM',
    frequency: 'Common',
    symptoms:
      'Background job, cached recordset, or browser tab attempts to read a field on a record ID that was deleted by another user or rolled back.',
    rootCause:
      'Reading fields on a browsed ID without checking `.exists()` first, or storing raw integer IDs across async boundaries where records can be unlinked.',
    brokenCode: `def process_queued_order(self, order_id):
    order = self.env["sale.order"].browse(order_id)
    # Crashes with MissingError if order_id was deleted!
    return order.name`,
    brokenLanguage: 'python',
    fixedCode: `def process_queued_order(self, order_id):
    order = self.env["sale.order"].browse(order_id).exists()
    if not order:
        return False
    return order.name`,
    fixedLanguage: 'python',
    debugCommand:
      'odoo-bin shell -d odoo20_dev --no-http  # Verify: env["sale.order"].browse(42).exists()',
    relatedLessonId: 'orm-db-performance',
  },
  {
    id: 'in-failed-sql-tx',
    errorType: 'psycopg2.errors.InFailedSqlTransaction',
    signature: 'InFailedSqlTransaction: current transaction is aborted, commands ignored until end of transaction block',
    category: 'Database',
    frequency: 'Production Critical',
    symptoms:
      'After catching a Python Exception inside a loop, the very next harmless ORM call (`rec.write(...)`) fails with InFailedSqlTransaction.',
    rootCause:
      'A PostgreSQL error (such as IntegrityError or division by zero) occurred inside a `try:` block that was NOT wrapped in `with self.env.cr.savepoint():`.',
    brokenCode: `try:
    self.env["res.partner"].create(bad_vals)
except Exception as err:
    # Cursor is ALREADY aborted -> crashes here!
    log.write({"error_message": str(err)})`,
    brokenLanguage: 'python',
    fixedCode: `try:
    with self.env.cr.savepoint():
        self.env["res.partner"].create(bad_vals)
except Exception as err:
    # Savepoint rolled back cleanly -> cursor is healthy!
    log.write({"error_message": str(err)})`,
    fixedLanguage: 'python',
    debugCommand:
      'odoo-bin -d odoo20_dev -u my_module --test-tags /my_module --stop-after-init',
    relatedLessonId: 'transactions-locking',
  },
  {
    id: 'recursion-error',
    errorType: 'RecursionError',
    signature: 'RecursionError: maximum recursion depth exceeded while calling a Python object',
    category: 'ORM',
    frequency: 'Common',
    symptoms:
      'Saving a form hangs briefly and crashes with a 1,000-line Python stack trace repeating `write()` -> `_compute_*` -> `write()`.',
    rootCause:
      'Overriding `write()` and calling `self.write()` inside it without checking a context recursion guard or whether the target value actually changed.',
    brokenCode: `def write(self, vals):
    res = super().write(vals)
    # Unconditionally re-enters write() forever!
    self.write({"x_last_synced": fields.Datetime.now()})
    return res`,
    brokenLanguage: 'python',
    fixedCode: `def write(self, vals):
    res = super().write(vals)
    if not self.env.context.get("skip_sync_stamp"):
        self.with_context(skip_sync_stamp=True).write(
            {"x_last_synced": fields.Datetime.now()}
        )
    return res`,
    fixedLanguage: 'python',
    debugCommand:
      'python -m debugpy --listen 5678 odoo-bin -d odoo20_dev --workers=0',
    relatedLessonId: 'oo-inheritance-mro',
  },
  {
    id: 'xpath-not-located',
    errorType: 'ParseError / XPath Not Found',
    signature: 'ValueError: Element \'<xpath expr="//sheet/group/group[2]/div[3]">\' cannot be located in parent view',
    category: 'Views & XML',
    frequency: 'Very Common',
    symptoms:
      'Module fails to install or upgrade (`-u`) right after upgrading Odoo or installing another community module.',
    rootCause:
      'A brittle positional XPath (`group[2]/div[3]`) no longer matches because the parent view structure shifted.',
    brokenCode: `<xpath expr="//sheet/group/group[2]/div[3]" position="after">
    <field name="x_contract_ref"/>
</xpath>`,
    brokenLanguage: 'xml',
    fixedCode: `<!-- Anchor on semantic field name instead of positional div index -->
<xpath expr="//field[@name='payment_term_id']" position="after">
    <field name="x_contract_ref"/>
</xpath>`,
    fixedLanguage: 'xml',
    debugCommand:
      'odoo-bin -d odoo20_dev -u my_module --dev=xml --stop-after-init',
    relatedLessonId: 'resilient-xml-owl',
  },
  {
    id: 'incompatible-companies',
    errorType: 'UserError: Incompatible companies',
    signature: 'UserError: Incompatible companies on records: \'SO0018\' belongs to company \'EU GmbH\' and \'Warehouse\' belongs to \'US Corp\'',
    category: 'Multi-Company',
    frequency: 'Common',
    symptoms:
      'Works on single-company staging databases, then fails randomly in production multi-company environments or inside nightly crons.',
    rootCause:
      'Creating or confirming records without `.with_company(record.company_id)`, causing defaults or searches to pull records from the cron user’s default company.',
    brokenCode: `# Inside an ir.cron looping across multiple companies:
for order in orders:
    order.action_confirm()  # Uses OdooBot's default company context!`,
    brokenLanguage: 'python',
    fixedCode: `for order in orders:
    # Align self.env.company before running company-sensitive business logic
    order.with_company(order.company_id).action_confirm()`,
    fixedLanguage: 'python',
    debugCommand:
      'odoo-bin -d odoo20_dev --test-tags /my_module:TestMultiCompany --stop-after-init',
    relatedLessonId: 'multi-company-currency',
  },
  {
    id: 'n-plus-one-timeout',
    errorType: 'Real time limit exceeded (120s)',
    signature: 'odoo.service.server: Worker (1482) Real time limit (120/120s) reached.',
    category: 'Performance',
    frequency: 'Production Critical',
    symptoms:
      'List views, computed fields, or scheduled jobs run fast with 20 test rows but time out and get killed by worker watchdog once real customer data reaches 10,000+ rows.',
    rootCause:
      'N+1 SQL queries inside loops (`search()` or single-ID `browse()` inside `for rec in self:`) or unbounded `ir.cron` loops without `limit=N` batching.',
    brokenCode: `def _compute_total_invoiced(self):
    for partner in self:
        invs = self.env["account.move"].search([("partner_id", "=", partner.id)])
        partner.x_total = sum(invs.mapped("amount_total"))`,
    brokenLanguage: 'python',
    fixedCode: `def _compute_total_invoiced(self):
    grouped = self.env["account.move"]._read_group(
        [("partner_id", "in", self.ids), ("state", "=", "posted")],
        ["partner_id"],
        ["amount_total:sum"],
    )
    totals = dict(grouped)
    for partner in self:
        partner.x_total = totals.get(partner, 0.0)`,
    fixedLanguage: 'python',
    debugCommand:
      'odoo-bin -d odoo20_dev --log-handler=odoo.sql_db:DEBUG',
    relatedLessonId: 'orm-db-performance',
  },
  {
    id: 'external-id-overwrite',
    errorType: 'Sequence / Cron Reset on Upgrade',
    signature: 'psycopg2.errors.UniqueViolation: duplicate key value violates unique constraint "sale_order_name_uniq"',
    category: 'Database',
    frequency: 'Common',
    symptoms:
      'Immediately after deploying a minor update with `odoo-bin -u`, document sequences collide or admin-customized cron schedules revert to defaults.',
    rootCause:
      'Seed records (`ir.sequence`, `ir.cron`, `mail.template`) were defined in XML without `<odoo noupdate="1">`, causing `-u` to overwrite user-modified database values.',
    brokenCode: `<odoo>
    <record id="seq_contract" model="ir.sequence">
        <field name="number_next">1</field>
    </record>
</odoo>`,
    brokenLanguage: 'xml',
    fixedCode: `<odoo noupdate="1">
    <record id="seq_contract" model="ir.sequence">
        <field name="name">Contract Sequence</field>
        <field name="code">custom.contract</field>
        <field name="padding">5</field>
    </record>
</odoo>`,
    fixedLanguage: 'xml',
    debugCommand:
      'psql -d odoo20_dev -c "SELECT module, name, noupdate FROM ir_model_data WHERE model = \'ir.sequence\';"',
    relatedLessonId: 'data-files-noupdate',
  },
  {
    id: 'removed-svl',
    errorType: "KeyError: 'stock.valuation.layer'",
    signature: "KeyError: 'stock.valuation.layer'",
    category: 'Performance',
    frequency: 'Production Critical',
    symptoms:
      'Upgraded Odoo 17–19 inventory valuation reports or custom stock hooks crash immediately on registry lookup.',
    rootCause:
      'Odoo 20.0 CE removes stock.valuation.layer. Move values are stored directly on stock.move (value, remaining_qty), and manual valuation history lives on product.value.',
    brokenCode: `layers = self.env["stock.valuation.layer"].search([
    ("product_id", "=", product.id),
])`,
    brokenLanguage: 'python',
    fixedCode: `grouped = self.env["stock.move"]._read_group(
    domain=[("product_id", "=", product.id), ("state", "=", "done")],
    groupby=["product_id"],
    aggregates=["value:sum", "remaining_qty:sum"],
)`,
    fixedLanguage: 'python',
    debugCommand:
      'grep -rn "stock.valuation.layer" custom_addons/',
    relatedLessonId: 'p2p-valuation',
  },
  {
    id: 'removed-stock-scrap',
    errorType: "KeyError: 'stock.scrap'",
    signature: "KeyError: 'stock.scrap'",
    category: 'ORM',
    frequency: 'Common',
    symptoms:
      'Custom scrap scripts or automated quality-rejection workflows crash immediately on env["stock.scrap"].',
    rootCause:
      'Odoo 20.0 CE unifies scrap directly on stock.move (is_scrap=True, action_scrap(), scrap_reason_tag_ids).',
    brokenCode: `scrap = self.env["stock.scrap"].create({
    "product_id": product.id,
    "scrap_qty": 1.0,
})`,
    brokenLanguage: 'python',
    fixedCode: `move = self.env["stock.move"].create({
    "product_id": product.id,
    "quantity": 1.0,
    "is_scrap": True,
    "scrap_reason_tag_ids": [(4, reason_tag.id)],
})
move.action_scrap()`,
    fixedLanguage: 'python',
    debugCommand:
      'grep -rn "stock.scrap" custom_addons/',
    relatedLessonId: 'returns-backorders-scrap',
  },
  {
    id: 'json2-unprocessable-ids',
    errorType: '422 UnprocessableEntity (/json/2/)',
    signature: 'cannot call res.partner.search with ids',
    category: 'ORM',
    frequency: 'Common',
    symptoms:
      'External JSON-2 integration calling POST /json/2/<model>/<method> fails with HTTP 422.',
    rootCause:
      'WebJson2Controller (addons/rpc/controllers/json2.py:75) rejects non-empty ids on @api.model methods and validates kwargs with inspect.signature().',
    brokenCode: `# Passing ids to an @api.model method on /json/2/
{"ids": [1], "domain": [["is_company", "=", true]]}`,
    brokenLanguage: 'json',
    fixedCode: `# Omit ids on @api.model methods; pass only signature kwargs
{"domain": [["is_company", "=", true]], "limit": 5}`,
    fixedLanguage: 'json',
    debugCommand:
      'curl -i -X POST "$ODOO_URL/json/2/res.partner/search" -H "Authorization: Bearer $API_KEY" -H "Content-Type: application/json" -d \'{"domain": [], "limit": 5}\'',
    relatedLessonId: 'json2-api-security',
  },
  {
    id: 'search-filter-rng-error',
    errorType: 'ParseError: Invalid <filter> attribute',
    signature: 'Invalid attribute start_month on element filter (RNG validation failed)',
    category: 'Views & XML',
    frequency: 'Common',
    symptoms:
      'Upgrading a custom search view to Odoo 20 fails during XML RelaxNG schema validation.',
    rootCause:
      'Odoo 20 removed start_month, end_month, start_year, and end_year attributes from <filter date="..."/> (see odoo/upgrade_code/20.0-00-search-date-filters.py).',
    brokenCode: `<filter name="filter_date" date="date_order" start_month="-2" end_month="0"/>`,
    brokenLanguage: 'xml',
    fixedCode: `<filter name="filter_date" date="date_order"/>`,
    fixedLanguage: 'xml',
    debugCommand:
      'grep -rnE "start_month|end_month|start_year|end_year" custom_addons/',
    relatedLessonId: 'resilient-xml-owl',
  },
];
