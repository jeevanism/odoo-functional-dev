import { Lesson } from '../types/curriculum';

export const PRODUCTION_LESSONS: Lesson[] = [
  {
    id: 'debugging-profiling',
    number: '10',
    pillar: 'production',
    pillarLabel: 'Production Essentials',
    title: 'Debugging & Profiling Workflows',
    subtitle: 'Read Odoo tracebacks fast, attach VS Code debugpy, use --dev=all, and hunt slow SQL with the built-in Profiler.',
    apps: ['base', 'web'],
    readMinutes: 11,
    businessTrigger: {
      scenario:
        'A Sales Order confirmation takes 11 seconds in staging and occasionally throws an obscure KeyError deep inside the ORM registry. Developers are wasting hours adding print() statements and restarting the server.',
      stakeholder: 'Backend Developer Team',
      constraint:
        'Diagnose both the traceback root cause and the exact slow SQL/Python frames in minutes without modifying core Odoo files.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Rapid Local Dev Mode (--dev=all)',
        functionalAction: 'Developer edits a Python model or XML view and reloads the browser—changes apply without manual module upgrades.',
        functionalState: 'Auto-reloads Python files, bypasses XML view cache, and serves unminified Owl assets.',
        technicalMethod: 'odoo-bin --dev=reload,xml,qweb,assets',
        technicalTables: ['ir_ui_view', 'ir_asset'],
        technicalSqlOrHook:
          'Never run --dev=all in production! Use it locally to eliminate manual -u cycles while iterating on views and Python.',
      },
      {
        stepNumber: 2,
        title: 'Attaching VS Code Debugger (debugpy)',
        functionalAction: 'Set a breakpoint inside _prepare_invoice() and click Create Invoice in the UI.',
        functionalState: 'Execution pauses live; inspect self, self.env.context, vals, and call stack interactively.',
        technicalMethod: 'python -m debugpy --listen 5678 odoo-bin --workers=0',
        technicalTables: [],
        technicalSqlOrHook:
          'Always use --workers=0 and --limit-time-real=99999 during interactive debugging so the worker watchdog does not kill your paused session.',
      },
      {
        stepNumber: 3,
        title: 'Odoo Built-In Profiler & --log-sql',
        functionalAction: 'Enable Profiling from the Debug menu (bug icon) -> Start Profiling, click Confirm, then open the flamegraph.',
        functionalState: 'Visual flamegraph pinpoints the exact Python line and SQL query consuming 9.4s of the 11s request.',
        technicalMethod: 'ir.profile + --log-sql / --log-handler=odoo.sql_db:DEBUG',
        technicalTables: ['ir_profile'],
        technicalSqlOrHook:
          'Combine ir.profile flamegraphs with PostgreSQL EXPLAIN ANALYZE to distinguish missing indexes from N+1 ORM loops.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'traceback',
          label: 'Traceback Triage',
          model: 'Bottom-Up Frame Scan',
          table: 'odoo.log',
          role: 'Locate the last frame inside custom_addons before core ORM',
          keyFields: ['Model', 'Method', 'Context'],
        },
        {
          id: 'debugpy',
          label: 'VS Code debugpy',
          model: '--workers=0',
          table: 'Port 5678',
          role: 'Live breakpoint inspection of recordsets & env.context',
          keyFields: ['self', 'vals', 'self.env.context'],
        },
        {
          id: 'profiler',
          label: 'Odoo Profiler (ir.profile)',
          model: 'ir.profile',
          table: 'ir_profile',
          role: 'Records SQL count, execution time & Python call flamegraph',
          keyFields: ['sql_count', 'duration', 'speedscope'],
        },
      ],
      edges: [
        {
          from: 'traceback',
          to: 'debugpy',
          label: 'Reproduce Interactively',
          bridgeModule: 'debugpy / VS Code',
          hookMethod: 'launch.json attach on localhost:5678',
          explanation:
            'Inspect live ORM cache and context flags directly instead of guessing with print() statements.',
        },
        {
          from: 'debugpy',
          to: 'profiler',
          label: 'Measure SQL & Latency',
          bridgeModule: 'base (ir.profile)',
          hookMethod: 'odoo.tools.profiler.Profiler',
          explanation:
            'Programmatically wrap suspicious methods with Profiler() or toggle UI profiling to export Speedscope flamegraphs.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Print-Debugging & Production-Unsafe Flags',
      naiveFile: 'debug_naive.sh',
      naiveLanguage: 'bash',
      naiveCode: `# Pitfall 1: Scattering print() in core Odoo source files
# Pitfall 2: Attaching debugger with workers > 0 (hits random child process!)
odoo-bin -d prod_copy --workers=4 --dev=all

# Pitfall 3: Enabling --log-sql globally in production fills disks in minutes`,
      naivePitfalls: [
        'Editing core Odoo files with print() pollutes git status and slows iteration.',
        'Debugging with --workers=4 fails unpredictably because each HTTP request lands on a different forked worker.',
        'Leaving --dev=all or --log-sql enabled in production degrades security and floods disk I/O.',
      ],
      engineeredTitle: 'Clean VS Code Debug + Scoped Profiler Workflow',
      engineeredFile: 'debug_and_profile.py',
      engineeredLanguage: 'python',
      engineeredCode: `# 1. Start Odoo locally with debugpy & single-process worker mode:
# python -m debugpy --listen 0.0.0.0:5678 ./odoo-bin \\
#   -d odoo20_dev --workers=0 --dev=reload,xml,qweb --limit-time-real=99999

# 2. Scope SQL + Python profiling cleanly to a single suspicious method:
from odoo.tools.profiler import Profiler

class SaleOrder(models.Model):
    _inherit = "sale.order"

    def action_confirm(self):
        # Temporarily capture a Speedscope flamegraph in ir.profile
        with Profiler(db=self.env.cr.dbname, collectors=["sql", "traces_async"]):
            return super().action_confirm()

# 3. Or inspect a single module's SQL logs without flooding everything:
# odoo-bin -d odoo20_dev --log-handler=odoo.sql_db:DEBUG --log-handler=odoo.addons.custom_sale:DEBUG`,
      engineeredWins: [
        'Single-process --workers=0 guarantees VS Code breakpoints hit deterministically.',
        'Scoped Profiler() captures exact SQL counts and flamegraphs directly in ir.profile.',
        'Targeted --log-handler keeps console output focused on your custom addon.',
      ],
    },
    sandbox: {
      prompt:
        'Your VS Code debugger attaches to Odoo cleanly, but breakpoints inside your custom controller are randomly skipped or timed out after 60 seconds. What two CLI flags fix this?',
      options: [
        {
          id: 'opt-a',
          label: '--workers=0 and --limit-time-real=99999',
          codePreview: 'python -m debugpy --listen 5678 odoo-bin --workers=0 --limit-time-real=99999',
          isCorrect: true,
          feedback:
            'Correct. --workers=0 runs single-process threaded mode so debugpy catches every request, and raising limit-time-real prevents the watchdog from killing paused breakpoints.',
        },
        {
          id: 'opt-b',
          label: '--workers=8 and --without-demo=all',
          codePreview: 'odoo-bin --workers=8 --without-demo=all',
          isCorrect: false,
          feedback:
            'Incorrect. Increasing workers makes debugger attachment worse because forked child workers are separate OS processes.',
        },
        {
          id: 'opt-c',
          label: '--stop-after-init and --test-enable',
          codePreview: 'odoo-bin --stop-after-init --test-enable',
          isCorrect: false,
          feedback:
            'Incorrect. --stop-after-init shuts Odoo down right after loading, before you can click anything in the browser.',
        },
      ],
      verificationTitle: 'Interactive Shell Inspection (odoo-bin shell)',
      verificationFile: 'scripts/inspect_shell.sh',
      verificationLanguage: 'bash',
      verificationCode: `# Drop into an interactive Python shell with live env & rollback safety
odoo-bin shell -d odoo20_dev --no-http

# Inside shell:
>>> so = env["sale.order"].search([], limit=1)
>>> so._prepare_invoice()`,
      odooBinCommand: 'odoo-bin shell -d odoo20_dev --no-http',
      companionPath: 'odoo20-atlas-companion/production/debugging-profiling',
    },
    keyTakeaways: [
      'Use --dev=reload,xml,qweb locally and --workers=0 + --limit-time-real=99999 when attaching VS Code debugpy.',
      'Use Odoo’s built-in ir.profile flamegraph before optimizing—measure SQL count and hot frames first.',
      'Use `odoo-bin shell -d <db> --no-http` to prototype ORM queries interactively without touching code.',
    ],
  },
  {
    id: 'multi-company-currency',
    number: '11',
    pillar: 'production',
    pillarLabel: 'Production Essentials',
    title: 'Multi-Company & Multi-Currency Pitfalls',
    subtitle: 'Prevent silent cross-company bugs using check_company=True, company_dependent=True, and ir.access domains.',
    apps: ['base', 'account', 'sale'],
    readMinutes: 13,
    businessTrigger: {
      scenario:
        'A multi-subsidiary group (US USD & EU EUR) reports that Sales Orders in Company EU occasionally pull Company US’s tax accounts and default warehouse, causing accounting crashes on invoice posting.',
      stakeholder: 'Group Controller',
      constraint:
        'Enforce strict relational company integrity at the ORM layer, support per-company field values, and convert currencies accurately on posting date.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Company Switcher & allowed_company_ids Context',
        functionalAction: 'User toggles Company EU as active (and checks Company US for visibility) in the top-right company switcher.',
        functionalState: 'self.env.company is Company EU; self.env.companies contains [Company EU, Company US].',
        technicalMethod: 'self.env.company vs self.env.companies (allowed_company_ids)',
        technicalTables: ['res_company'],
        technicalSqlOrHook:
          'Always pass .with_company(record.company_id) before calling defaults or cross-model helpers during crons or multi-company batches!',
      },
      {
        stepNumber: 2,
        title: 'Enforcing Relational Consistency (check_company=True)',
        functionalAction: 'User selects a custom Analytic/Warehouse relation on a Company EU document.',
        functionalState: 'Dropdown automatically filters to Company EU (or global) records and blocks cross-company mismatches on save.',
        technicalMethod: '_check_company_auto = True + fields.Many2one(..., check_company=True)',
        technicalTables: ['sale_order', 'stock_warehouse'],
        technicalSqlOrHook:
          'Without check_company=True, a user with both companies enabled can link a US warehouse onto an EU order.',
      },
      {
        stepNumber: 3,
        title: 'Per-Company Properties & Multi-Currency Conversion',
        functionalAction: 'Same product has different expense accounts in US vs EU, and an order in GBP converts to EUR at invoice date.',
        functionalState: 'company_dependent=True stores a JSONB map per company; currency._convert() uses exact company rate on date.',
        technicalMethod: 'company_dependent=True & currency._convert(amount, to_currency, company, date)',
        technicalTables: ['product_template', 'res_currency_rate'],
        technicalSqlOrHook:
          'Never multiply manually by currency.rate—always call from_currency._convert(amount, to_currency, company, date).',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'env_company',
          label: 'Company Context',
          model: 'self.env.company / company_ids',
          table: 'res_company',
          role: 'Active company vs allowed_company_ids visibility list',
          keyFields: ['company_id', 'currency_id'],
        },
        {
          id: 'check_company',
          label: 'ORM Integrity Guard',
          model: '_check_company_auto = True',
          table: 'custom_contract',
          role: 'Automatically validates all check_company=True Many2one links',
          keyFields: ['company_id', 'warehouse_id', 'partner_id'],
        },
        {
          id: 'ir_access_mc',
          label: 'Odoo 20 ir.access Domain',
          model: 'ir.access',
          table: 'ir_access',
          role: 'Enforces [("|", ("company_id", "=", False), ("company_id", "in", company_ids))]',
          keyFields: ['operation', 'domain'],
        },
      ],
      edges: [
        {
          from: 'env_company',
          to: 'check_company',
          label: '.with_company(rec.company_id)',
          bridgeModule: 'odoo.models.BaseModel',
          hookMethod: '_check_company()',
          explanation:
            'Setting _check_company_auto = True automatically runs _check_company() on create() and write().',
        },
        {
          from: 'check_company',
          to: 'ir_access_mc',
          label: 'Global Row Isolation',
          bridgeModule: 'base (ir.access)',
          hookMethod: 'Empty group_id global rule',
          explanation:
            'In Odoo 20, an ir.access record with an empty group_id applies globally as an AND restriction across all users.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Company-Blind Model & Raw Currency Rate Math',
      naiveFile: 'models/contract_mc_naive.py',
      naiveLanguage: 'python',
      naiveCode: `class CustomContract(models.Model):
    _name = "custom.contract"
    _description = "Client Contract"

    # Pitfall 1: No company_id or check_company=True -> cross-company links allowed!
    warehouse_id = fields.Many2one("stock.warehouse")
    amount = fields.Float()
    currency_id = fields.Many2one("res.currency")

    def get_company_amount(self):
        # Pitfall 2: Manual division by currency.rate ignores company & date!
        return self.amount / self.currency_id.rate`,
      naivePitfalls: [
        'Missing company_id and check_company=True allows linking a US warehouse onto an EU contract.',
        'Dividing by currency.rate directly ignores historical rates on the transaction date and company-specific rate tables.',
        'Missing a global ir.access multi-company domain exposes EU contracts to US staff.',
      ],
      engineeredTitle: 'Odoo 20 Multi-Company & Currency Safe Model',
      engineeredFile: 'models/contract_mc_safe.py',
      engineeredLanguage: 'python',
      engineeredCode: `from odoo import fields, models


class CustomContract(models.Model):
    _name = "custom.contract"
    _description = "Client Contract"
    _check_company_auto = True

    company_id = fields.Many2one(
        "res.company",
        required=True,
        default=lambda self: self.env.company,
        index=True,
    )
    warehouse_id = fields.Many2one(
        "stock.warehouse",
        check_company=True,
    )
    # Per-company configurable setting stored cleanly in JSONB
    x_default_account_id = fields.Many2one(
        "account.account",
        company_dependent=True,
    )
    date_signed = fields.Date(default=fields.Date.context_today)
    currency_id = fields.Many2one(
        "res.currency",
        required=True,
        default=lambda self: self.env.company.currency_id,
    )
    amount = fields.Monetary(currency_field="currency_id")

    def get_company_amount(self):
        self.ensure_one()
        return self.currency_id._convert(
            self.amount,
            self.company_id.currency_id,
            self.company_id,
            self.date_signed or fields.Date.context_today(self),
        )`,
      engineeredWins: [
        '_check_company_auto = True + check_company=True guarantees cross-company consistency in both UI and Python.',
        'company_dependent=True stores distinct default accounts per subsidiary cleanly.',
        'currency_id._convert() respects exact subsidiary exchange rates and rounding rules.',
      ],
    },
    sandbox: {
      prompt:
        'A scheduled cron (running under Company A) loops through invoices belonging to Companies A, B, and C and posts them. What prevents Company B’s invoice from accidentally using Company A’s tax or journal defaults?',
      options: [
        {
          id: 'opt-a',
          label: 'Switch context per invoice company: invoice.with_company(invoice.company_id).action_post()',
          codePreview: 'for inv in invoices:\n    inv.with_company(inv.company_id).action_post()',
          isCorrect: true,
          feedback:
            'Correct. .with_company(inv.company_id) aligns self.env.company and allowed_company_ids with the target record’s company before executing business logic.',
        },
        {
          id: 'opt-b',
          label: 'Call invoice.sudo().action_post()',
          codePreview: 'inv.sudo().action_post()',
          isCorrect: false,
          feedback:
            'Incorrect. .sudo() bypasses access rules but does NOT change self.env.company—company_dependent fields will still read Company A’s values!',
        },
        {
          id: 'opt-c',
          label: 'Clear company_id before posting',
          codePreview: 'inv.company_id = False',
          isCorrect: false,
          feedback:
            'Incorrect. Accounting moves strictly require a valid company_id.',
        },
      ],
      verificationTitle: 'Multi-Company Guard Test',
      verificationFile: 'tests/test_multi_company_guard.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.exceptions import UserError
from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestMultiCompanyContract(TransactionCase):
    def test_blocks_cross_company_warehouse(self):
        comp_a = self.env["res.company"].create({"name": "US Corp"})
        comp_b = self.env["res.company"].create({"name": "EU GmbH"})
        wh_b = self.env["stock.warehouse"].with_company(comp_b).create({
            "name": "Berlin WH", "code": "BER", "company_id": comp_b.id,
        })
        with self.assertRaises(UserError):
            self.env["custom.contract"].create({
                "company_id": comp_a.id,
                "warehouse_id": wh_b.id,
            })`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_contract_mc --test-tags /custom_contract_mc --stop-after-init',
      companionPath: 'odoo20-atlas-companion/production/custom_contract_mc',
    },
    prChallenge: {
      title: 'Multi-Company Security & Field Review',
      scenario: 'Review this multi-company contract extension for silent cross-company data leaks. Click the buggy lines.',
      lines: [
        { lineNumber: 1, code: 'class CustomContract(models.Model):', kind: 'context' },
        { lineNumber: 2, code: '    _name = "custom.contract"', kind: 'context' },
        {
          lineNumber: 3,
          code: '    partner_id = fields.Many2one("res.partner")',
          kind: 'add',
          bug: {
            title: 'Missing check_company=True on Relational Field',
            impact: 'Allows linking a Company A contract to a Company B partner without ValidationError.',
            fix: 'Set _check_company_auto = True and check_company=True on company-scoped relations.',
          },
        },
        {
          lineNumber: 4,
          code: '# ir.access.csv domain: [("company_id", "=", user.company_id.id)]',
          kind: 'add',
          bug: {
            title: 'Single-Company Domain Ignores Multi-Company Switcher',
            impact: 'Uses user.company_id.id instead of company_ids, breaking users who activate multiple allowed companies.',
            fix: 'Use [("company_id", "in", company_ids)] on an empty-group global restriction row.',
          },
        },
      ],
    },
    keyTakeaways: [
      'Set _check_company_auto = True and check_company=True on every company-scoped Many2one field.',
      'In crons and multi-company batches, always switch context with .with_company(record.company_id).',
      'Always convert currencies using currency._convert(amount, to_currency, company, date).',
    ],
  },
  {
    id: 'qweb-pdf-mail',
    number: '12',
    pillar: 'production',
    pillarLabel: 'Production Essentials',
    title: 'QWeb PDF Reports & Mail Templates',
    subtitle: 'Inherit Invoice and Delivery Slip PDFs safely with t-call, semantic XPaths, paper formats, and mail templates.',
    apps: ['account', 'sale', 'mail'],
    readMinutes: 12,
    businessTrigger: {
      scenario:
        'A client needs their custom Contract Reference and a QR payment block added to the standard Invoice PDF and Customer Invoice email—without duplicating account.report_invoice_document or breaking multi-language translations.',
      stakeholder: 'Operations & Finance Team',
      constraint:
        'Must inherit standard QWeb report templates cleanly, respect partner lang context, and use proper paperformat margins.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Inheriting Core QWeb Templates Safely',
        functionalAction: 'Accountant clicks Print -> Invoices; the PDF displays the new Contract Reference block in the customer’s language.',
        functionalState: 'Standard layout, tax totals, and localization fields remain intact during future Odoo upgrades.',
        technicalMethod: '<template inherit_id="account.report_invoice_document">',
        technicalTables: ['ir_ui_view', 'ir_actions_report'],
        technicalSqlOrHook:
          'Never copy-paste an entire core report template! Inherit via semantic XPath (e.g. //div[@id="informations"]) so localization patches still apply.',
      },
      {
        stepNumber: 2,
        title: 'Paper Formats & Header/Footer Layout (t-call)',
        functionalAction: 'Custom Shipping Label prints on 4x6 thermal stock instead of A4 paper.',
        functionalState: 'Bound report.paperformat sets exact page height, width, DPI, and zero margins.',
        technicalMethod: 'report.paperformat + <t t-call="web.external_layout">',
        technicalTables: ['report_paperformat', 'ir_actions_report'],
        technicalSqlOrHook:
          'Wrap custom multi-page reports in web.html_container + web.external_layout (or web.basic_layout for labels).',
      },
      {
        stepNumber: 3,
        title: 'Dynamic Mail Templates with Safe Formatting',
        functionalAction: 'Clicking Send & Print pre-fills the email subject with the Contract Reference in the recipient’s locale.',
        functionalState: 'Mail template renders safely even when x_contract_ref is empty.',
        technicalMethod: 'mail.template with QWeb body_html and safe t-out expressions',
        technicalTables: ['mail_template'],
        technicalSqlOrHook:
          'Always use t-out (auto-escaped) instead of t-raw for user-entered fields to prevent XSS/HTML injection in emails and PDFs.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'report_action',
          label: 'Report Action & Paperformat',
          model: 'ir.actions.report / report.paperformat',
          table: 'ir_act_report_xml',
          role: 'Binds model, template name, filename & PDF page dimensions',
          keyFields: ['report_name', 'paperformat_id', 'print_report_name'],
        },
        {
          id: 'qweb_doc',
          label: 'Inherited QWeb Template',
          model: 'ir.ui.view (qweb)',
          table: 'ir_ui_view',
          role: 'Patches account.report_invoice_document via semantic XPath',
          keyFields: ['inherit_id', 't-out', 't-if'],
        },
        {
          id: 'mail_tpl',
          label: 'Mail Template',
          model: 'mail.template',
          table: 'mail_template',
          role: 'Renders localized email body & attaches compiled PDF',
          keyFields: ['lang', 'subject', 'body_html', 'report_template_ids'],
        },
      ],
      edges: [
        {
          from: 'report_action',
          to: 'qweb_doc',
          label: 'QWeb Compile -> PDF',
          bridgeModule: 'web (ir.actions.report)',
          hookMethod: '_render_qweb_pdf()',
          explanation:
            'Compiles inherited QWeb templates per record using doc.partner_id.lang and renders PDF with configured paperformat.',
        },
        {
          from: 'qweb_doc',
          to: 'mail_tpl',
          label: 'Email Attachment Render',
          bridgeModule: 'mail',
          hookMethod: 'mail.template.send_mail()',
          explanation:
            'Generates the PDF attachment on the fly and injects safe t-out expressions into the HTML body.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Duplicated Core Template & Unsafe Inline Markup',
      naiveFile: 'reports/invoice_report_naive.xml',
      naiveLanguage: 'xml',
      naiveCode: `<!-- Pitfall 1: Copy-pasting the entire core invoice template breaks l10n_* modules! -->
<template id="my_copied_invoice_doc">
    <t t-call="web.external_layout">
        <div class="page">
            <!-- Pitfall 2: Hardcoded English text & missing t-if guard -->
            <p>Contract: <t t-raw="o.x_contract_ref"/></p>
        </div>
    </t>
</template>`,
      naivePitfalls: [
        'Replacing or duplicating account.report_invoice_document drops country-specific tax and e-invoicing localization blocks.',
        'Using t-raw on user-supplied text creates HTML/XSS injection risks inside PDFs and emails.',
        'Missing t-if renders empty label headers on invoices without a contract reference.',
      ],
      engineeredTitle: 'Clean QWeb Inheritance & Safe t-out Escaping',
      engineeredFile: 'reports/invoice_report_clean.xml',
      engineeredLanguage: 'xml',
      engineeredCode: `<odoo>
    <template id="report_invoice_document_contract" inherit_id="account.report_invoice_document">
        <!-- Anchor on semantic ID #informations -->
        <xpath expr="//div[@id='informations']" position="inside">
            <div class="col-auto col-3 mw-100 mb-2" t-if="o.x_contract_ref" name="contract_ref">
                <strong>Contract Ref:</strong>
                <p class="m-0" t-out="o.x_contract_ref"/>
            </div>
        </xpath>
    </template>

    <!-- Custom Thermal Label Paper Format (4x6 in) -->
    <record id="paperformat_thermal_4x6" model="report.paperformat">
        <field name="name">Thermal Shipping Label 4x6</field>
        <field name="format">custom</field>
        <field name="page_width">102</field>
        <field name="page_height">152</field>
        <field name="orientation">Portrait</field>
        <field name="margin_top">4</field>
        <field name="margin_bottom">4</field>
        <field name="margin_left">4</field>
        <field name="margin_right">4</field>
        <field name="dpi">203</field>
    </record>
</odoo>`,
      engineeredWins: [
        'Inherits account.report_invoice_document cleanly so all localization packs keep working.',
        'Guards rendering with t-if and escapes output safely with t-out.',
        'Demonstrates explicit report.paperformat configuration for custom physical layouts.',
      ],
    },
    sandbox: {
      prompt:
        'Why should you always use <span t-out="o.x_contract_ref"/> instead of <span t-raw="o.x_contract_ref"/> in QWeb PDF reports and mail templates?',
      options: [
        {
          id: 'opt-a',
          label: 't-out automatically HTML-escapes plain strings to prevent XSS and broken PDF markup',
          codePreview: '<p class="m-0" t-out="o.x_contract_ref"/>',
          isCorrect: true,
          feedback:
            'Correct. t-out escapes untrusted strings automatically while still rendering Markup() objects when intentionally trusted.',
        },
        {
          id: 'opt-b',
          label: 't-out automatically converts currencies to USD',
          codePreview: '# Currency conversion',
          isCorrect: false,
          feedback:
            'Incorrect. Currency formatting uses t-options=\'{"widget": "monetary", "display_currency": o.currency_id}\'.',
        },
        {
          id: 'opt-c',
          label: 't-raw does not work inside inherit_id templates',
          codePreview: '# Invalid inside inherit_id',
          isCorrect: false,
          feedback:
            'Incorrect. The issue with t-raw is security (HTML injection) and deprecation in modern Odoo QWeb.',
        },
      ],
      verificationTitle: 'QWeb Render Verification Test',
      verificationFile: 'tests/test_invoice_qweb.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestInvoiceQwebReport(TransactionCase):
    def test_contract_ref_renders_escaped_in_qweb(self):
        partner = self.env["res.partner"].create({"name": "Nordic Co"})
        inv = self.env["account.move"].create({
            "move_type": "out_invoice",
            "partner_id": partner.id,
            "x_contract_ref": "CTR <2026>",
        })
        html, _ = self.env["ir.actions.report"]._render_qweb_html(
            "account.account_invoices", inv.ids
        )
        self.assertIn(b"CTR &lt;2026&gt;", html)`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_invoice_qweb --test-tags /custom_invoice_qweb --stop-after-init',
      companionPath: 'odoo20-atlas-companion/production/custom_invoice_qweb',
    },
    keyTakeaways: [
      'Always inherit core QWeb templates via semantic XPath rather than duplicating them.',
      'Use t-out (never t-raw) for user data to avoid broken HTML and XSS vulnerabilities.',
      'Test report rendering quickly in CI using _render_qweb_html() without waiting for PDF engine overhead.',
    ],
  },
  {
    id: 'cron-workers',
    number: '13',
    pillar: 'production',
    pillarLabel: 'Production Essentials',
    title: 'Background Jobs (ir.cron) & Worker Architecture',
    subtitle: 'Batch-process large datasets without hitting limit_time_real, chain follow-up runs via _trigger(), and size workers.',
    apps: ['base'],
    readMinutes: 12,
    businessTrigger: {
      scenario:
        'A nightly ERP sync cron processes 120,000 stock records in a single loop—repeatedly getting killed by limit_time_real (120s) and limit_memory_hard, causing endless rollbacks and starving other scheduled actions.',
      stakeholder: 'DevOps & Platform Engineer',
      constraint:
        'Process records in bounded batches with explicit progress tracking, trigger immediate continuation safely, and size workers + max_cron_threads properly.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'Bounded Batch Processing Inside ir.cron',
        functionalAction: 'Scheduled action wakes up every hour and processes 200 pending queue records per chunk.',
        functionalState: 'Each chunk finishes in ~4 seconds, safely below limit_time_real and limit_memory_hard.',
        technicalMethod: 'search(domain, limit=200) + ir.cron._commit_progress()',
        technicalTables: ['ir_cron', 'ir_cron_trigger'],
        technicalSqlOrHook:
          'Only inside dedicated ir.cron batch runners (never HTTP requests) should you commit per batch via ir.cron._commit_progress(processed=count).',
      },
      {
        stepNumber: 2,
        title: 'Chaining Follow-Up Runs with _trigger()',
        functionalAction: 'If more than 200 pending records remain, the cron schedules itself to run again immediately.',
        functionalState: '120,000 records drain steadily across clean, resilient chunks without hogging a single 30-minute transaction.',
        technicalMethod: 'self.env.ref("my_mod.ir_cron_sync")._trigger()',
        technicalTables: ['ir_cron_trigger'],
        technicalSqlOrHook:
          'Call _trigger() when remaining records exist so the cron worker yields, releases memory, and picks up the next chunk cleanly.',
      },
      {
        stepNumber: 3,
        title: 'Production Worker & Cron Thread Sizing',
        functionalAction: 'Configure odoo.conf so web users never stall while heavy background crons run.',
        functionalState: 'Dedicated HTTP workers serve browser traffic while max_cron_threads executes scheduled jobs in parallel.',
        technicalMethod: 'workers = (CPU * 2) + 1 | max_cron_threads = 2',
        technicalTables: [],
        technicalSqlOrHook:
          'Never set max_cron_threads higher than needed—each cron thread holds its own PostgreSQL connection and memory budget.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'cron_worker',
          label: 'Cron Worker Thread',
          model: 'ir.cron',
          table: 'ir_cron',
          role: 'Polls ir_cron & ir_cron_trigger independently of HTTP workers',
          keyFields: ['interval_number', 'nextcall', 'active'],
        },
        {
          id: 'batch_chunk',
          label: 'Bounded Batch (limit=200)',
          model: 'x_sync_queue',
          table: 'x_sync_queue',
          role: 'Processes fixed slice under time & memory limits',
          keyFields: ['state', 'attempts', 'last_error'],
        },
        {
          id: 'cron_trigger',
          label: 'Self-Chaining Trigger',
          model: 'ir.cron._trigger()',
          table: 'ir_cron_trigger',
          role: 'Schedules immediate next batch if backlog remains',
          keyFields: ['cron_id', 'call_at'],
        },
      ],
      edges: [
        {
          from: 'cron_worker',
          to: 'batch_chunk',
          label: 'Bounded Slice + Savepoint',
          bridgeModule: 'base (ir.cron)',
          hookMethod: 'search(..., limit=200) + _commit_progress()',
          explanation:
            'Keeps memory flat and prevents a failure on record #95,000 from rolling back the first 94,999 records.',
        },
        {
          from: 'batch_chunk',
          to: 'cron_trigger',
          label: 'More Work Remaining?',
          bridgeModule: 'base (ir.cron)',
          hookMethod: 'cron._trigger()',
          explanation:
            'Yields the worker cleanly and inserts an immediate ir.cron.trigger row when backlog > 0.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Unbounded Monolithic Cron Loop',
      naiveFile: 'models/sync_cron_naive.py',
      naiveLanguage: 'python',
      naiveCode: `class StockSyncCron(models.Model):
    _name = "custom.stock.sync"

    @api.model
    def _cron_sync_all_products(self):
        # Pitfall 1: Loads 120,000 records into memory at once!
        pending = self.search([("state", "=", "pending")])
        for rec in pending:
            # Pitfall 2: Gets killed by limit_time_real at record #4,000
            # -> Rolls back ALL 4,000 records and repeats forever!
            rec._push_to_erp()`,
      naivePitfalls: [
        'Loading unbounded recordsets spikes RAM past limit_memory_hard.',
        'Hitting limit_time_real aborts the entire transaction, rolling back every record processed so far.',
        'Starves other ir.cron jobs sharing the cron thread pool.',
      ],
      engineeredTitle: 'Bounded Batch Cron with Savepoints & _trigger()',
      engineeredFile: 'models/sync_cron_batched.py',
      engineeredLanguage: 'python',
      engineeredCode: `import logging
from odoo import api, models

_logger = logging.getLogger(__name__)
BATCH_SIZE = 200


class StockSyncCron(models.Model):
    _name = "custom.stock.sync"
    _description = "Batched Stock Sync Queue"

    @api.model
    def _cron_sync_products(self):
        batch = self.search([("state", "=", "pending")], order="id asc", limit=BATCH_SIZE)
        if not batch:
            return

        processed = 0
        for rec in batch:
            try:
                with self.env.cr.savepoint():
                    rec._push_to_erp()
                    rec.write({"state": "done", "last_error": False})
            except Exception as err:
                _logger.warning("Sync failed for record %s: %s", rec.id, err)
                rec.write({"state": "error", "last_error": str(err)})
            processed += 1

        # Report batch progress to Odoo's cron scheduler
        self.env["ir.cron"]._commit_progress(processed=processed)

        # If more work remains, schedule an immediate follow-up run
        if self.search_count([("state", "=", "pending")]):
            self.env.ref("custom_stock_sync.ir_cron_sync_products")._trigger()`,
      engineeredWins: [
        'Caps memory and runtime strictly to BATCH_SIZE records per invocation.',
        'Isolates per-record errors via savepoint so one bad record never stalls the queue.',
        'Chains remaining backlog automatically with ir.cron._trigger().',
      ],
    },
    sandbox: {
      prompt:
        'A production server has 4 vCPUs and heavy scheduled jobs that take 25 seconds each. Which odoo.conf baseline prevents crons from blocking web requests?',
      options: [
        {
          id: 'opt-a',
          label: 'workers = 9, max_cron_threads = 2, limit_time_real = 120',
          codePreview: 'workers = 9\nmax_cron_threads = 2\nlimit_time_real = 120',
          isCorrect: true,
          feedback:
            'Correct. Using (CPU * 2) + 1 HTTP workers with dedicated max_cron_threads isolates web traffic from background jobs while keeping memory bounded.',
        },
        {
          id: 'opt-b',
          label: 'workers = 0, max_cron_threads = 16',
          codePreview: 'workers = 0\nmax_cron_threads = 16',
          isCorrect: false,
          feedback:
            'Incorrect. workers = 0 disables multiprocessing (GIL-bound) and 16 cron threads will exhaust CPU and PostgreSQL connections.',
        },
        {
          id: 'opt-c',
          label: 'workers = 2, limit_time_real = 36000',
          codePreview: 'workers = 2\nlimit_time_real = 36000',
          isCorrect: false,
          feedback:
            'Incorrect. Raising limit_time_real to 10 hours masks runaway loops and lets hung workers starve the entire site.',
        },
      ],
      verificationTitle: 'Cron Batch & Trigger Test',
      verificationFile: 'tests/test_batched_cron.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestBatchedCron(TransactionCase):
    def test_cron_triggers_followup_when_backlog_exists(self):
        cron = self.env.ref("custom_stock_sync.ir_cron_sync_products")
        # Verify trigger mechanism inserts an ir.cron.trigger record
        before = self.env["ir.cron.trigger"].search_count([("cron_id", "=", cron.id)])
        cron._trigger()
        after = self.env["ir.cron.trigger"].search_count([("cron_id", "=", cron.id)])
        self.assertGreater(after, before)`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_stock_sync --test-tags /custom_stock_sync --stop-after-init',
      companionPath: 'odoo20-atlas-companion/production/custom_stock_sync',
    },
    keyTakeaways: [
      'Always slice large ir.cron datasets with limit=N and isolate each item in a savepoint.',
      'Use ir.cron._commit_progress() and cron._trigger() to drain backlogs without hitting limit_time_real.',
      'Size production workers around (vCPUs * 2) + 1 and keep max_cron_threads conservative (1–2).',
    ],
  },
  {
    id: 'data-files-noupdate',
    number: '14',
    pillar: 'production',
    pillarLabel: 'Production Essentials',
    title: 'Data Files, External IDs & noupdate="1"',
    subtitle: 'Understand ir.model.data upgrade semantics so module upgrades (-u) never wipe out user-configured records.',
    apps: ['base'],
    readMinutes: 10,
    businessTrigger: {
      scenario:
        'After deploying a minor module upgrade (-u my_module), all customer-edited email templates, sequence numbers, and scheduled cron intervals were silently reset back to factory defaults.',
      stakeholder: 'ERP Administrator & Customer Success',
      constraint:
        'Prevent -u upgrades from clobbering user-editable data while still allowing code-owned views, actions, and security rules to update cleanly.',
    },
    dualLensSteps: [
      {
        stepNumber: 1,
        title: 'How ir.model.data Tracks Every XML Record',
        functionalAction: 'Admin edits a scheduled action interval from 1 hour to 15 minutes in the UI.',
        functionalState: 'The database record changes, while ir.model.data still links module.xml_id -> (model, res_id).',
        technicalMethod: 'ir.model.data (module, name, model, res_id, noupdate)',
        technicalTables: ['ir_model_data', 'ir_cron'],
        technicalSqlOrHook:
          'When odoo-bin -u runs, Odoo checks ir_model_data.noupdate: if False, XML values OVERWRITE the user’s database changes!',
      },
      {
        stepNumber: 2,
        title: 'When to Use noupdate="1" vs noupdate="0"',
        functionalAction: 'Views and menus update automatically on deploy; sequences, crons, and mail templates keep admin customizations.',
        functionalState: 'Zero surprise regressions after production deployments.',
        technicalMethod: '<odoo noupdate="1"> for user-editable defaults; <odoo> (noupdate="0") for UI views/actions',
        technicalTables: ['ir_model_data'],
        technicalSqlOrHook:
          'Put ir.sequence, ir.cron, mail.template, and seed configuration inside <odoo noupdate="1">; keep ir.ui.view and ir.actions.act_window updatable.',
      },
      {
        stepNumber: 3,
        title: 'Updating noupdate="1" Records Safely in Migrations',
        functionalAction: 'A new release genuinely needs to patch a bug in an existing mail template without wiping all other fields.',
        functionalState: 'A targeted post-migration script updates only the necessary field cleanly once.',
        technicalMethod: 'migrations/20.0.1.1.0/post-migrate.py',
        technicalTables: ['ir_model_data'],
        technicalSqlOrHook:
          'Flipping noupdate="1" back to "0" in XML does NOT retroactively update existing databases—ir_model_data.noupdate is stored in the DB! Use a migration script instead.',
      },
    ],
    flowMap: {
      nodes: [
        {
          id: 'xml_file',
          label: 'Module XML File',
          model: 'data/ir_cron_data.xml',
          table: 'Source File',
          role: 'Declares XML ID & initial noupdate flag on install',
          keyFields: ['id', 'model', 'noupdate'],
        },
        {
          id: 'ir_model_data',
          label: 'External ID Registry',
          model: 'ir.model.data',
          table: 'ir_model_data',
          role: 'Maps module.xml_id -> (model, res_id) & stores DB noupdate boolean',
          keyFields: ['module', 'name', 'res_id', 'noupdate'],
        },
        {
          id: 'upgrade_engine',
          label: 'Upgrade Loader (-u)',
          model: 'convert_file()',
          table: 'Target Table',
          role: 'Skips record if ir_model_data.noupdate is True; overwrites if False',
          keyFields: ['mode="update"', 'migrations/'],
        },
      ],
      edges: [
        {
          from: 'xml_file',
          to: 'ir_model_data',
          label: 'First Install (-i)',
          bridgeModule: 'odoo.tools.convert',
          hookMethod: 'ir.model.data._update()',
          explanation:
            'Creates the target record and persists noupdate=True/False into ir_model_data.',
        },
        {
          from: 'ir_model_data',
          to: 'upgrade_engine',
          label: 'Module Upgrade (-u)',
          bridgeModule: 'odoo.modules.loading',
          hookMethod: 'post-migrate.py for intentional schema/data patches',
          explanation:
            'If noupdate=True in DB, -u preserves admin edits. Intentional patches belong in versioned migration scripts.',
        },
      ],
    },
    codeComparison: {
      naiveTitle: 'Updatable Sequence & Cron (Wipes Admin Edits on -u!)',
      naiveFile: 'data/sequence_naive.xml',
      naiveLanguage: 'xml',
      naiveCode: `<odoo>
    <!-- Pitfall: Default noupdate="0" resets number_next & admin prefix on EVERY -u! -->
    <record id="seq_custom_contract" model="ir.sequence">
        <field name="name">Contract Sequence</field>
        <field name="code">custom.contract</field>
        <field name="prefix">CTR/%(year)s/</field>
        <field name="padding">5</field>
        <field name="number_next">1</field>
    </record>
</odoo>`,
      naivePitfalls: [
        'Every `odoo-bin -u` resets number_next back to 1 (causing duplicate sequence errors!) and erases admin prefix edits.',
        'Putting ir.cron without noupdate="1" re-activates crons that admins intentionally paused.',
        'Mixing noupdate="1" seed records and updatable views in the same file creates maintenance hazards.',
      ],
      engineeredTitle: 'Separated noupdate="1" Data + Versioned Migration',
      engineeredFile: 'data/sequence_data.xml',
      engineeredLanguage: 'xml',
      engineeredCode: `<!-- data/sequence_data.xml -->
<odoo noupdate="1">
    <record id="seq_custom_contract" model="ir.sequence">
        <field name="name">Contract Sequence</field>
        <field name="code">custom.contract</field>
        <field name="prefix">CTR/%(year)s/</field>
        <field name="padding">5</field>
        <field name="company_id" eval="False"/>
    </record>
</odoo>

<!-- Separate file: views/contract_views.xml stays noupdate="0" -->
<!-- Need to patch an existing noupdate="1" record in v20.0.1.1.0?
     Use migrations/20.0.1.1.0/post-migrate.py:
def migrate(cr, version):
    env = api.Environment(cr, SUPERUSER_ID, {})
    seq = env.ref("custom_contract.seq_custom_contract", raise_if_not_found=False)
    if seq and seq.padding < 6:
        seq.padding = 6
-->`,
      engineeredWins: [
        'Protects sequences, crons, and mail templates from being overwritten on every deployment.',
        'Keeps XML views and actions in separate noupdate="0" files so UI improvements deploy automatically.',
        'Documents the exact post-migrate.py pattern when a controlled one-time update is needed.',
      ],
    },
    sandbox: {
      prompt:
        'A module already installed in production had <odoo noupdate="1"> on a mail.template. A developer edits the XML file to remove noupdate="1" and runs `odoo-bin -u my_mod`. What happens?',
      options: [
        {
          id: 'opt-a',
          label: 'Nothing updates—because ir_model_data.noupdate is stored as True in the database',
          codePreview: '-- Stored in DB:\nSELECT noupdate FROM ir_model_data WHERE name = \'mail_tpl_contract\'; -- true',
          isCorrect: true,
          feedback:
            'Correct. Removing noupdate="1" from XML only affects brand-new installations. Existing databases keep noupdate=True in ir_model_data unless updated via a migration script.',
        },
        {
          id: 'opt-b',
          label: 'Odoo immediately overwrites the mail template with the new XML',
          codePreview: '# Overwrites immediately',
          isCorrect: false,
          feedback:
            'Incorrect. Odoo checks the persisted ir_model_data.noupdate column in PostgreSQL, which remains True.',
        },
        {
          id: 'opt-c',
          label: 'Odoo deletes the record and recreates it with a new ID',
          codePreview: '# Deletes and recreates',
          isCorrect: false,
          feedback:
            'Incorrect. Odoo preserves the existing res_id and skips updating records marked noupdate=True.',
        },
      ],
      verificationTitle: 'External ID & noupdate Verification',
      verificationFile: 'tests/test_external_ids.py',
      verificationLanguage: 'python',
      verificationCode: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestDataFileNoUpdate(TransactionCase):
    def test_sequence_is_protected_by_noupdate(self):
        imd = self.env["ir.model.data"].search([
            ("module", "=", "custom_contract"),
            ("name", "=", "seq_custom_contract"),
        ], limit=1)
        self.assertTrue(imd.noupdate, "Sequences MUST have noupdate=1!")`,
      odooBinCommand:
        'odoo-bin -d odoo20_dev -u custom_contract --test-tags /custom_contract:TestDataFileNoUpdate --stop-after-init',
      companionPath: 'odoo20-atlas-companion/production/custom_contract',
    },
    keyTakeaways: [
      'Always wrap ir.sequence, ir.cron, mail.template, and editable seed records in <odoo noupdate="1">.',
      'Keep UI views, menus, and actions in separate noupdate="0" files so upgrades deploy cleanly.',
      'Remember that noupdate is persisted in ir_model_data; use versioned post-migrate.py scripts for targeted production updates.',
    ],
  },
];
