import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  FolderOpen,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { CodeBlock } from './CodeBlock';
import { CodeLanguage } from '../types/curriculum';

export type GeneratorTab = 'ir-access' | 'xpath' | 'manifest';

interface GeneratorsViewProps {
  initialTab?: GeneratorTab;
}

interface AccessRuleRow {
  id: string;
  xmlId: string;
  name: string;
  modelId: string;
  groupId: string;
  ops: { c: boolean; r: boolean; u: boolean; d: boolean };
  domain: string;
}

const DEFAULT_ACCESS_RULES: AccessRuleRow[] = [
  {
    id: 'r1',
    xmlId: 'access_contract_global_mc',
    name: 'Contract Multi-Company Global',
    modelId: 'custom.contract',
    groupId: '',
    ops: { c: true, r: true, u: true, d: true },
    domain: "['|', ('company_id', '=', False), ('company_id', 'in', company_ids)]",
  },
  {
    id: 'r2',
    xmlId: 'access_contract_sales_user',
    name: 'Contract Sales Representative',
    modelId: 'custom.contract',
    groupId: 'sales_team.group_sale_salesman',
    ops: { c: true, r: true, u: true, d: false },
    domain: "[('user_id', '=', user.id)]",
  },
  {
    id: 'r3',
    xmlId: 'access_contract_sales_mgr',
    name: 'Contract Sales Manager',
    modelId: 'custom.contract',
    groupId: 'sales_team.group_sale_manager',
    ops: { c: true, r: true, u: true, d: true },
    domain: '',
  },
];

function formatOpCode(ops: AccessRuleRow['ops']): string {
  let code = '';
  if (ops.c) code += 'c';
  if (ops.r) code += 'r';
  if (ops.u) code += 'u';
  if (ops.d) code += 'd';
  return code || 'r';
}

function escapeCsvCell(value: string): string {
  if (!value) return '';
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

const XPATH_PRESETS: Record<
  string,
  {
    label: string;
    parentXml: string;
    expr: string;
    position: 'after' | 'before' | 'inside' | 'replace' | 'attributes';
    patchXml: string;
  }
> = {
  sale_form: {
    label: 'sale.view_order_form',
    parentXml: `<form string="Sales Order">
  <header>
    <button name="action_confirm" string="Confirm" type="object"/>
    <field name="state" widget="statusbar"/>
  </header>
  <sheet>
    <div class="oe_button_box" name="button_box">
      <button name="action_view_delivery" type="object" class="oe_stat_button"/>
    </div>
    <group name="sale_header">
      <group name="partner_details">
        <field name="partner_id"/>
        <field name="payment_term_id"/>
      </group>
      <group name="order_details">
        <field name="date_order"/>
        <field name="pricelist_id"/>
      </group>
    </group>
    <notebook>
      <page string="Order Lines" name="order_lines">
        <field name="order_line"/>
      </page>
      <page string="Other Info" name="other_information">
        <group name="sale_info">
          <field name="user_id"/>
        </group>
      </page>
    </notebook>
  </sheet>
</form>`,
    expr: "//field[@name='partner_id']",
    position: 'after',
    patchXml: `<field name="x_contract_ref" placeholder="CTR-2026-001"/>`,
  },
  picking_form: {
    label: 'stock.view_picking_form',
    parentXml: `<form string="Transfer">
  <header>
    <button name="button_validate" string="Validate" type="object"/>
    <field name="state" widget="statusbar"/>
  </header>
  <sheet>
    <group>
      <group name="picking_main">
        <field name="partner_id"/>
        <field name="picking_type_id"/>
      </group>
      <group name="picking_dates">
        <field name="scheduled_date"/>
        <field name="origin"/>
      </group>
    </group>
  </sheet>
</form>`,
    expr: "//field[@name='origin']",
    position: 'after',
    patchXml: `<field name="x_contract_ref" readonly="1"/>`,
  },
  invoice_qweb: {
    label: 'account.report_invoice_document',
    parentXml: `<div class="page">
  <h2>Invoice <span t-field="o.name"/></h2>
  <div id="informations" class="row mt-4 mb-4">
    <div class="col-auto col-3" name="invoice_date">
      <strong>Invoice Date:</strong>
      <p t-field="o.invoice_date"/>
    </div>
    <div class="col-auto col-3" name="due_date">
      <strong>Due Date:</strong>
      <p t-field="o.invoice_date_due"/>
    </div>
  </div>
</div>`,
    expr: "//div[@id='informations']",
    position: 'inside',
    patchXml: `<div class="col-auto col-3" t-if="o.x_contract_ref" name="contract_ref">
  <strong>Contract Ref:</strong>
  <p t-out="o.x_contract_ref"/>
</div>`,
  },
};

function serializePrettyXml(node: Node, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (node.nodeType === Node.TEXT_NODE) {
    const trimmed = (node.textContent ?? '').trim();
    return trimmed ? `${pad}${trimmed}` : '';
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';

  const el = node as Element;
  const attrs = Array.from(el.attributes)
    .map((a) => ` ${a.name}="${a.value}"`)
    .join('');

  const children = Array.from(el.childNodes).filter(
    (c) => c.nodeType === Node.ELEMENT_NODE || (c.nodeType === Node.TEXT_NODE && (c.textContent ?? '').trim() !== '')
  );

  if (children.length === 0) {
    return `${pad}<${el.tagName}${attrs}/>`;
  }

  if (children.length === 1 && children[0].nodeType === Node.TEXT_NODE) {
    return `${pad}<${el.tagName}${attrs}>${(children[0].textContent ?? '').trim()}</${el.tagName}>`;
  }

  const inner = children
    .map((c) => serializePrettyXml(c, indent + 1))
    .filter(Boolean)
    .join('\n');

  return `${pad}<${el.tagName}${attrs}>\n${inner}\n${pad}</${el.tagName}>`;
}

const DEPENDENCY_OPTIONS = [
  'base',
  'sale',
  'sale_stock',
  'purchase',
  'stock',
  'account',
  'planning',
  'point_of_sale',
  'pos_stock',
  'mail',
];

export function GeneratorsView({ initialTab = 'ir-access' }: GeneratorsViewProps) {
  const [activeTab, setActiveTab] = useState<GeneratorTab>(initialTab);

  // --- Tool 1: ir.access.csv Builder State ---
  const [rules, setRules] = useState<AccessRuleRow[]>(DEFAULT_ACCESS_RULES);
  const [accessFormat, setAccessFormat] = useState<'csv' | 'xml'>('csv');
  const [simGroup, setSimGroup] = useState('sales_team.group_sale_salesman');
  const [simOp, setSimOp] = useState<'r' | 'c' | 'u' | 'd'>('u');

  // --- Tool 2: XPath Live Tester State ---
  const [xpathPresetKey, setXpathPresetKey] = useState<string>('sale_form');
  const [parentXml, setParentXml] = useState(XPATH_PRESETS.sale_form.parentXml);
  const [xpathExpr, setXpathExpr] = useState(XPATH_PRESETS.sale_form.expr);
  const [xpathPosition, setXpathPosition] = useState<
    'after' | 'before' | 'inside' | 'replace' | 'attributes'
  >(XPATH_PRESETS.sale_form.position);
  const [patchXml, setPatchXml] = useState(XPATH_PRESETS.sale_form.patchXml);

  // --- Tool 3: v20 Manifest & Module Scaffolder State ---
  const [modTechName, setModTechName] = useState('custom_sale_deposit');
  const [modTitle, setModTitle] = useState('Sales Deposit Delivery Guard');
  const [modCategory, setModCategory] = useState('Sales/Sales');
  const [modAuthor, setModAuthor] = useState('Engineering Team');
  const [modLicense, setModLicense] = useState('LGPL-3');
  const [modDepends, setModDepends] = useState<string[]>(['sale_stock', 'account']);
  const [includeModel, setIncludeModel] = useState(true);
  const [includeViews, setIncludeViews] = useState(true);
  const [includeAccess, setIncludeAccess] = useState(true);
  const [includeCron, setIncludeCron] = useState(false);
  const [includeReport, setIncludeReport] = useState(false);
  const [includeTests, setIncludeTests] = useState(true);
  const [selectedFile, setSelectedFile] = useState<string>('__manifest__.py');

  // === Tool 1 Derived Output & Simulator ===
  const generatedAccessCsv = useMemo(() => {
    const header = 'id,name,model_id,group_id/id,operation,domain';
    const rows = rules.map((r) =>
      [
        r.xmlId,
        r.name,
        r.modelId,
        r.groupId,
        formatOpCode(r.ops),
        r.domain,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    return [header, ...rows].join('\n');
  }, [rules]);

  const generatedAccessXml = useMemo(() => {
    const recs = rules
      .map((r) => {
        const groupLine = r.groupId
          ? `\n        <field name="group_id" ref="${r.groupId}"/>`
          : '\n        <!-- Empty group_id = Odoo 20 global AND restriction -->';
        const domainLine = r.domain
          ? `\n        <field name="domain">${r.domain}</field>`
          : '';
        return `    <record id="${r.xmlId}" model="ir.access">
        <field name="name">${r.name}</field>
        <field name="model_id" search="[('model', '=', '${r.modelId}')]"/>${groupLine}
        <field name="operation">${formatOpCode(r.ops)}</field>${domainLine}
    </record>`;
      })
      .join('\n\n');
    return `<odoo>\n${recs}\n</odoo>`;
  }, [rules]);

  const accessSimulation = useMemo(() => {
    const globalRules = rules.filter((r) => !r.groupId.trim());
    const groupRules = rules.filter((r) => r.groupId.trim() === simGroup.trim());
    const grantedByGroup = groupRules.some((r) => formatOpCode(r.ops).includes(simOp));
    const activeGlobalDomains = globalRules
      .filter((r) => formatOpCode(r.ops).includes(simOp) && r.domain.trim())
      .map((r) => r.domain.trim());
    const groupDomains = groupRules
      .filter((r) => formatOpCode(r.ops).includes(simOp) && r.domain.trim())
      .map((r) => r.domain.trim());

    return {
      allowed: grantedByGroup,
      activeGlobalDomains,
      groupDomains,
    };
  }, [rules, simGroup, simOp]);

  const handleDownloadCsv = () => {
    const blob = new Blob([generatedAccessCsv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ir.access.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // === Tool 2 Derived XPath Evaluation ===
  const xpathEvaluation = useMemo(() => {
    const warnings: string[] = [];
    if (/\[\d+\]/.test(xpathExpr)) {
      warnings.push(
        'Positional index detected (e.g. [1], [2]). Prefer semantic anchors like //field[@name="..."] or //page[@name="..."] so Odoo upgrades do not break your view.'
      );
    }
    if (/fa-[a-z0-9-]+/i.test(patchXml)) {
      warnings.push(
        'Legacy Font Awesome fa-* class detected in patch XML. Migrate to Odoo 20 Material Symbols (<span class="material-symbols-outlined">...</span>).'
      );
    }
    if (/attrs=/i.test(patchXml)) {
      warnings.push(
        'Legacy attrs="..." syntax detected. Use direct inline Python expressions (invisible="...", readonly="...", required="...").'
      );
    }

    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(parentXml, 'application/xml');
      const parseErr = doc.querySelector('parsererror');
      if (parseErr) {
        return {
          ok: false,
          error: 'Parent XML syntax error: check unclosed tags or quotes.',
          matchCount: 0,
          mergedXml: '',
          warnings,
        };
      }

      const result = doc.evaluate(
        xpathExpr,
        doc,
        null,
        XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
        null
      );

      if (result.snapshotLength === 0) {
        return {
          ok: false,
          error: `Element '<xpath expr="${xpathExpr}">' cannot be located in parent view.`,
          matchCount: 0,
          mergedXml: '',
          warnings,
        };
      }

      const target = result.snapshotItem(0) as Element;
      const patchDoc = parser.parseFromString(`<wrapper>${patchXml}</wrapper>`, 'application/xml');
      if (patchDoc.querySelector('parsererror')) {
        return {
          ok: false,
          error: 'Patch XML syntax error: check your injected tags.',
          matchCount: result.snapshotLength,
          mergedXml: '',
          warnings,
        };
      }

      const nodesToInsert = Array.from(patchDoc.documentElement.childNodes).map((n) =>
        doc.importNode(n, true)
      );

      if (xpathPosition === 'after') {
        const parent = target.parentNode;
        if (parent) {
          const next = target.nextSibling;
          nodesToInsert.forEach((n) => parent.insertBefore(n, next));
        }
      } else if (xpathPosition === 'before') {
        const parent = target.parentNode;
        if (parent) {
          nodesToInsert.forEach((n) => parent.insertBefore(n, target));
        }
      } else if (xpathPosition === 'inside') {
        nodesToInsert.forEach((n) => target.appendChild(n));
      } else if (xpathPosition === 'replace') {
        const parent = target.parentNode;
        if (parent) {
          nodesToInsert.forEach((n) => parent.insertBefore(n, target));
          parent.removeChild(target);
        }
      } else if (xpathPosition === 'attributes') {
        nodesToInsert.forEach((n) => {
          if (n.nodeType === Node.ELEMENT_NODE) {
            const el = n as Element;
            const attrName = el.getAttribute('name');
            if (attrName) {
              target.setAttribute(attrName, el.textContent?.trim() ?? '');
            }
          }
        });
      }

      return {
        ok: true,
        error: '',
        matchCount: result.snapshotLength,
        mergedXml: serializePrettyXml(doc.documentElement),
        warnings,
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Invalid XPath expression.',
        matchCount: 0,
        mergedXml: '',
        warnings,
      };
    }
  }, [parentXml, xpathExpr, xpathPosition, patchXml]);

  // === Tool 3 Derived Module Scaffolder Files ===
  const safeTechName =
    modTechName
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .replace(/^_+|_+$/g, '') || 'custom_odoo20_module';

  const scaffoldFiles = useMemo(() => {
    const dataFiles: string[] = [];
    if (includeAccess) dataFiles.push('security/ir.access.csv');
    if (includeViews) dataFiles.push(`views/${safeTechName}_views.xml`);
    if (includeCron) dataFiles.push('data/ir_cron_data.xml');
    if (includeReport) dataFiles.push(`reports/${safeTechName}_report.xml`);

    const deps = modDepends.length > 0 ? modDepends : ['base'];
    const files: Record<string, { language: CodeLanguage; content: string }> = {};

    files['__manifest__.py'] = {
      language: 'python',
      content: `{
    "name": "${modTitle}",
    "version": "20.0.1.0.0",
    "category": "${modCategory}",
    "summary": "Odoo 20 native customization for ${modTitle}",
    "author": "${modAuthor}",
    "license": "${modLicense}",
    "depends": [${deps.map((d) => `"${d}"`).join(', ')}],
    "data": [
${dataFiles.map((f) => `        "${f}",`).join('\n')}
    ],
    "installable": True,
    "application": False,
}`,
    };

    files['__init__.py'] = {
      language: 'python',
      content: includeModel ? 'from . import models\n' : '# Add subpackages here\n',
    };

    if (includeModel) {
      files['models/__init__.py'] = {
        language: 'python',
        content: `from . import ${safeTechName}\n`,
      };
      const className = safeTechName
        .split('_')
        .map((p) => (p ? p[0].toUpperCase() + p.slice(1) : ''))
        .join('');
      files[`models/${safeTechName}.py`] = {
        language: 'python',
        content: `from odoo import api, fields, models


class ${className}(models.Model):
    _name = "${safeTechName.replace(/_/g, '.')}"
    _description = "${modTitle}"
    _check_company_auto = True

    name = fields.Char(required=True, index="trigram")
    company_id = fields.Many2one(
        "res.company",
        required=True,
        default=lambda self: self.env.company,
        index=True,
    )
    active = fields.Boolean(default=True)
`,
      };
    }

    if (includeAccess) {
      const modelDot = safeTechName.replace(/_/g, '.');
      files['security/ir.access.csv'] = {
        language: 'csv',
        content: `id,name,model_id,group_id/id,operation,domain
access_${safeTechName}_mc,${modTitle} Multi-Company,${modelDot},,crud,"['|', ('company_id', '=', False), ('company_id', 'in', company_ids)]"
access_${safeTechName}_user,${modTitle} User,${modelDot},base.group_user,cru,
access_${safeTechName}_admin,${modTitle} Admin,${modelDot},base.group_system,crud,`,
      };
    }

    if (includeViews) {
      const modelDot = safeTechName.replace(/_/g, '.');
      files[`views/${safeTechName}_views.xml`] = {
        language: 'xml',
        content: `<odoo>
    <record id="view_${safeTechName}_form" model="ir.ui.view">
        <field name="name">${modelDot}.form</field>
        <field name="model">${modelDot}</field>
        <field name="arch" type="xml">
            <form string="${modTitle}">
                <sheet>
                    <group name="main_group">
                        <field name="name"/>
                        <field name="company_id" groups="base.group_multi_company"/>
                    </group>
                </sheet>
            </form>
        </field>
    </record>
</odoo>`,
      };
    }

    if (includeCron) {
      files['data/ir_cron_data.xml'] = {
        language: 'xml',
        content: `<odoo noupdate="1">
    <!-- noupdate="1" protects production admin schedules during -u upgrades -->
    <record id="ir_cron_${safeTechName}_batch" model="ir.cron">
        <field name="name">${modTitle}: Batched Sync</field>
        <field name="model_id" ref="model_${safeTechName}"/>
        <field name="state">code</field>
        <field name="code">model._cron_process_batch()</field>
        <field name="interval_number">1</field>
        <field name="interval_type">hours</field>
    </record>
</odoo>`,
      };
    }

    if (includeReport) {
      files[`reports/${safeTechName}_report.xml`] = {
        language: 'xml',
        content: `<odoo>
    <template id="report_${safeTechName}_document">
        <t t-call="web.external_layout">
            <div class="page">
                <h2 t-out="doc.name"/>
            </div>
        </t>
    </template>
</odoo>`,
      };
    }

    if (includeTests) {
      const modelDot = safeTechName.replace(/_/g, '.');
      files['tests/__init__.py'] = {
        language: 'python',
        content: `from . import test_${safeTechName}\n`,
      };
      files[`tests/test_${safeTechName}.py`] = {
        language: 'python',
        content: `from odoo.tests import TransactionCase, tagged


@tagged("post_install", "-at_install")
class TestModuleSecurity(TransactionCase):
    def test_non_admin_user_can_create_record(self):
        user = self.env["res.users"].create({
            "name": "Standard Tester",
            "login": "std_tester_${safeTechName}",
            "group_ids": [(6, 0, [self.env.ref("base.group_user").id])],
        })
        rec = self.env["${modelDot}"].with_user(user).create({"name": "Check 01"})
        self.assertEqual(rec.name, "Check 01")
`,
      };
    }

    return files;
  }, [
    safeTechName,
    modTitle,
    modCategory,
    modAuthor,
    modLicense,
    modDepends,
    includeModel,
    includeViews,
    includeAccess,
    includeCron,
    includeReport,
    includeTests,
  ]);

  const fileList = Object.keys(scaffoldFiles);
  const activeScaffoldFile = scaffoldFiles[selectedFile] ? selectedFile : fileList[0];

  const toggleDependency = (dep: string) => {
    setModDepends((prev) =>
      prev.includes(dep) ? prev.filter((d) => d !== dep) : [...prev, dep]
    );
  };

  return (
    <div className="py-8 pb-20 space-y-8">
      {/* Header + Generator Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Zero-Login Client-Side Developer Utilities · Odoo 20.0 Native Output
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
            Odoo 20 Code Generators
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Build unified <code className="font-mono text-xs text-slate-800">ir.access.csv</code> security rules,
            live-test defensive XPath selectors against real XML views, or scaffold a v20 module tree in seconds.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto self-start lg:self-auto"
          role="tablist"
          aria-label="Odoo 20 code generators"
        >
          {(
            [
              { id: 'ir-access', label: 'ir.access.csv Builder' },
              { id: 'xpath', label: 'XPath Live Tester' },
              { id: 'manifest', label: 'v20 Module Scaffolder' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TOOL 1: Odoo 20 Unified ir.access.csv Builder + Simulator           */}
      {/* =================================================================== */}
      {activeTab === 'ir-access' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Unified <code className="font-mono text-base">ir.access</code> Rules Matrix
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Leave <code className="font-mono">group_id</code> empty for an Odoo 20 global restriction (applies via AND to all users).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRules((prev) => [
                      ...prev,
                      {
                        id: `r-${Date.now()}`,
                        xmlId: `access_custom_${prev.length + 1}`,
                        name: 'Custom Access Rule',
                        modelId: prev[0]?.modelId || 'custom.contract',
                        groupId: 'base.group_user',
                        ops: { c: false, r: true, u: false, d: false },
                        domain: '',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#714B67] hover:bg-[#5C3B53] rounded-md transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Rule</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download CSV</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">XML ID</th>
                    <th className="py-2.5 px-3">Model External ID</th>
                    <th className="py-2.5 px-3">Group ID (empty = global)</th>
                    <th className="py-2.5 px-3">Operations (c r u d)</th>
                    <th className="py-2.5 px-3">Domain Force</th>
                    <th className="py-2.5 px-2 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {rules.map((rule) => (
                    <tr key={rule.id}>
                      <td className="p-2">
                        <input
                          type="text"
                          value={rule.xmlId}
                          onChange={(e) =>
                            setRules((prev) =>
                              prev.map((r) =>
                                r.id === rule.id ? { ...r, xmlId: e.target.value } : r
                              )
                            )
                          }
                          aria-label="Rule XML ID"
                          className="w-40 font-mono text-xs px-2 py-1.5 border border-slate-200 rounded focus:outline-none focus:border-[#714B67]"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={rule.modelId}
                          onChange={(e) =>
                            setRules((prev) =>
                              prev.map((r) =>
                                r.id === rule.id ? { ...r, modelId: e.target.value } : r
                              )
                            )
                          }
                          aria-label="Model External ID"
                          className="w-44 font-mono text-xs px-2 py-1.5 border border-slate-200 rounded focus:outline-none focus:border-[#714B67]"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={rule.groupId}
                          placeholder="(Global restriction)"
                          onChange={(e) =>
                            setRules((prev) =>
                              prev.map((r) =>
                                r.id === rule.id ? { ...r, groupId: e.target.value } : r
                              )
                            )
                          }
                          aria-label="Group XML ID"
                          className="w-48 font-mono text-xs px-2 py-1.5 border border-slate-200 rounded placeholder:text-slate-400 focus:outline-none focus:border-[#714B67]"
                        />
                      </td>
                      <td className="p-2">
                        <div className="flex items-center gap-2">
                          {(['c', 'r', 'u', 'd'] as const).map((k) => (
                            <label
                              key={k}
                              className="inline-flex items-center gap-1 font-mono cursor-pointer select-none"
                            >
                              <input
                                type="checkbox"
                                checked={rule.ops[k]}
                                onChange={(e) =>
                                  setRules((prev) =>
                                    prev.map((r) =>
                                      r.id === rule.id
                                        ? { ...r, ops: { ...r.ops, [k]: e.target.checked } }
                                        : r
                                    )
                                  )
                                }
                                className="accent-[#714B67]"
                              />
                              <span>{k}</span>
                            </label>
                          ))}
                          <span className="font-mono font-semibold text-[#714B67] pl-1">
                            ({formatOpCode(rule.ops)})
                          </span>
                        </div>
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={rule.domain}
                          placeholder="Optional domain..."
                          onChange={(e) =>
                            setRules((prev) =>
                              prev.map((r) =>
                                r.id === rule.id ? { ...r, domain: e.target.value } : r
                              )
                            )
                          }
                          aria-label="Domain force expression"
                          className="w-64 font-mono text-xs px-2 py-1.5 border border-slate-200 rounded placeholder:text-slate-400 focus:outline-none focus:border-[#714B67]"
                        />
                      </td>
                      <td className="p-2 text-right">
                        <button
                          type="button"
                          onClick={() => setRules((prev) => prev.filter((r) => r.id !== rule.id))}
                          disabled={rules.length <= 1}
                          aria-label="Delete rule"
                          className="p-1.5 text-slate-400 hover:text-rose-700 disabled:opacity-30 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Live Generated CSV / XML Output */}
            <div className="xl:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Generated Odoo 20.0 Security File
                </span>
                <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded">
                  <button
                    type="button"
                    onClick={() => setAccessFormat('csv')}
                    className={`px-2.5 py-1 text-xs font-medium rounded ${
                      accessFormat === 'csv'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    ir.access.csv
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessFormat('xml')}
                    className={`px-2.5 py-1 text-xs font-medium rounded ${
                      accessFormat === 'xml'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    ir_access.xml
                  </button>
                </div>
              </div>

              <CodeBlock
                code={accessFormat === 'csv' ? generatedAccessCsv : generatedAccessXml}
                language={accessFormat === 'csv' ? 'csv' : 'xml'}
                filename={
                  accessFormat === 'csv'
                    ? 'security/ir.access.csv'
                    : 'security/ir_access.xml'
                }
                label="Odoo 20 Unified ir.access"
                variant="engineered"
              />
            </div>

            {/* Live Access Simulator */}
            <div className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Permission Simulator
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verify whether a non-admin user passes your current rules.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Simulated User Group</span>
                  <input
                    type="text"
                    value={simGroup}
                    onChange={(e) => setSimGroup(e.target.value)}
                    className="w-full font-mono text-xs px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-[#714B67]"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-xs font-medium text-slate-700">Operation to Test</span>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        { id: 'c', label: 'Create (c)' },
                        { id: 'r', label: 'Read (r)' },
                        { id: 'u', label: 'Write (u)' },
                        { id: 'd', label: 'Unlink (d)' },
                      ] as const
                    ).map((op) => (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setSimOp(op.id)}
                        className={`py-1.5 text-xs font-medium rounded transition-colors ${
                          simOp === op.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {op.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div
                className={`p-4 rounded-md border space-y-2 ${
                  accessSimulation.allowed
                    ? 'bg-teal-50/70 border-teal-200 text-teal-950'
                    : 'bg-rose-50/70 border-rose-200 text-rose-950'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {accessSimulation.allowed ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>Access Granted (Subject to Domains)</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-rose-700 shrink-0" />
                      <span>AccessError Raised</span>
                    </>
                  )}
                </div>

                {accessSimulation.allowed ? (
                  <div className="space-y-1.5 text-xs">
                    {accessSimulation.activeGlobalDomains.length > 0 && (
                      <div>
                        <span className="font-semibold">Global AND Restrictions:</span>
                        {accessSimulation.activeGlobalDomains.map((d, i) => (
                          <div key={i} className="font-mono text-[11px] mt-0.5 break-all">
                            {d}
                          </div>
                        ))}
                      </div>
                    )}
                    {accessSimulation.groupDomains.length > 0 ? (
                      <div>
                        <span className="font-semibold">Group Domain Filter:</span>
                        {accessSimulation.groupDomains.map((d, i) => (
                          <div key={i} className="font-mono text-[11px] mt-0.5 break-all">
                            {d}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div>No extra record-level domain on this group.</div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed">
                    No <code className="font-mono">ir.access</code> row grants operation{' '}
                    <code className="font-mono font-semibold">{simOp}</code> to group{' '}
                    <code className="font-mono">{simGroup || '(empty)'}</code>.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TOOL 2: XPath Live Tester & Upgrade-Safety Linter                   */}
      {/* =================================================================== */}
      {activeTab === 'xpath' && (
        <div className="space-y-6">
          {/* Preset Picker */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-4">
            <span className="text-xs font-semibold text-slate-700">
              Load Core Odoo 20 View Preset
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {Object.entries(XPATH_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setXpathPresetKey(key);
                    setParentXml(preset.parentXml);
                    setXpathExpr(preset.expr);
                    setXpathPosition(preset.position);
                    setPatchXml(preset.patchXml);
                  }}
                  className={`px-3 py-1.5 text-xs font-mono rounded-md border transition-colors ${
                    xpathPresetKey === key
                      ? 'bg-[#714B67] text-white border-[#714B67]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Inputs */}
            <div className="xl:col-span-6 space-y-4 bg-white border border-slate-200 rounded-lg p-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">
                    XPath Expression (<code className="font-mono">expr</code>)
                  </span>
                  <input
                    type="text"
                    value={xpathExpr}
                    onChange={(e) => setXpathExpr(e.target.value)}
                    className="w-full font-mono text-xs px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#714B67]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Position</span>
                  <select
                    value={xpathPosition}
                    onChange={(e) =>
                      setXpathPosition(
                        e.target.value as 'after' | 'before' | 'inside' | 'replace' | 'attributes'
                      )
                    }
                    className="w-full font-mono text-xs px-3 py-2 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#714B67]"
                  >
                    <option value="after">after</option>
                    <option value="before">before</option>
                    <option value="inside">inside</option>
                    <option value="replace">replace</option>
                    <option value="attributes">attributes</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  Injected Patch XML
                </span>
                <textarea
                  rows={4}
                  value={patchXml}
                  onChange={(e) => setPatchXml(e.target.value)}
                  className="w-full font-mono text-xs p-3 border border-slate-300 rounded-md focus:outline-none focus:border-[#714B67]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  Parent View XML (Editable)
                </span>
                <textarea
                  rows={13}
                  value={parentXml}
                  onChange={(e) => setParentXml(e.target.value)}
                  className="w-full font-mono text-xs p-3 border border-slate-300 rounded-md focus:outline-none focus:border-[#714B67]"
                />
              </label>
            </div>

            {/* Right Live Evaluation & Merged Output */}
            <div className="xl:col-span-6 space-y-4">
              {/* Match Status */}
              <div
                className={`p-4 rounded-lg border flex items-start gap-3 ${
                  xpathEvaluation.ok
                    ? 'bg-teal-50/70 border-teal-200 text-teal-950'
                    : 'bg-rose-50/70 border-rose-200 text-rose-950'
                }`}
              >
                {xpathEvaluation.ok ? (
                  <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
                )}
                <div className="text-xs space-y-1">
                  <div className="font-semibold text-sm">
                    {xpathEvaluation.ok
                      ? `Matched ${xpathEvaluation.matchCount} node${xpathEvaluation.matchCount > 1 ? 's' : ''} cleanly`
                      : 'XPath Match Failed'}
                  </div>
                  <p className="leading-relaxed">
                    {xpathEvaluation.ok
                      ? `Applied position="${xpathPosition}" on the first matched element.`
                      : xpathEvaluation.error}
                  </p>
                </div>
              </div>

              {/* Defensive Linter Warnings */}
              {xpathEvaluation.warnings.length > 0 && (
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Upgrade-Safety Linter Warnings</span>
                  </div>
                  <ul className="list-disc pl-5 text-xs space-y-1 leading-relaxed">
                    {xpathEvaluation.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Ready-to-Paste XPath Snippet */}
              <CodeBlock
                code={`<xpath expr="${xpathExpr}" position="${xpathPosition}">\n    ${patchXml.split('\n').join('\n    ')}\n</xpath>`}
                language="xml"
                label="Copyable XPath Patch"
                compact
              />

              {/* Live Merged Output XML */}
              {xpathEvaluation.ok && (
                <CodeBlock
                  code={xpathEvaluation.mergedXml}
                  language="xml"
                  label="Live Merged View Arch"
                  variant="engineered"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TOOL 3: Odoo 20 __manifest__.py & Module Scaffolder                 */}
      {/* =================================================================== */}
      {activeTab === 'manifest' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Config Form */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-5">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Module Specification (20.0.1.0.0)
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Technical Name</span>
                <input
                  type="text"
                  value={modTechName}
                  onChange={(e) => setModTechName(e.target.value)}
                  className="w-full font-mono text-xs px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#714B67]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Category</span>
                <input
                  type="text"
                  value={modCategory}
                  onChange={(e) => setModCategory(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#714B67]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Module Title</span>
              <input
                type="text"
                value={modTitle}
                onChange={(e) => setModTitle(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#714B67]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Author</span>
                <input
                  type="text"
                  value={modAuthor}
                  onChange={(e) => setModAuthor(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:border-[#714B67]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">License</span>
                <select
                  value={modLicense}
                  onChange={(e) => setModLicense(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md bg-white focus:outline-none focus:border-[#714B67]"
                >
                  <option value="LGPL-3">LGPL-3</option>
                  <option value="OEEL-1">OEEL-1</option>
                  <option value="OPL-1">OPL-1</option>
                </select>
              </label>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-700">
                Dependencies (<code className="font-mono">depends</code>)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DEPENDENCY_OPTIONS.map((dep) => {
                  const active = modDepends.includes(dep);
                  return (
                    <button
                      key={dep}
                      type="button"
                      onClick={() => toggleDependency(dep)}
                      className={`px-2.5 py-1 text-xs font-mono rounded border transition-colors ${
                        active
                          ? 'bg-[#714B67] text-white border-[#714B67]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {dep}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-700">
                Scaffold Components
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-700">
                {[
                  { label: 'Python Model (check_company)', checked: includeModel, set: setIncludeModel },
                  { label: 'Form & List XML Views', checked: includeViews, set: setIncludeViews },
                  { label: 'Unified ir.access.csv', checked: includeAccess, set: setIncludeAccess },
                  { label: 'Batched ir.cron (noupdate=1)', checked: includeCron, set: setIncludeCron },
                  { label: 'QWeb PDF Report', checked: includeReport, set: setIncludeReport },
                  { label: 'TransactionCase Tests', checked: includeTests, set: setIncludeTests },
                ].map((opt) => (
                  <label key={opt.label} className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="accent-[#714B67]"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Right Generated File Tree & Code Preview */}
          <div className="xl:col-span-7 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-4 bg-white border border-slate-200 rounded-lg p-3 space-y-1">
                <div className="flex items-center gap-1.5 px-2 py-1.5 text-xs font-mono font-semibold text-slate-900 border-b border-slate-100">
                  <FolderOpen className="w-3.5 h-3.5 text-[#714B67] shrink-0" />
                  <span className="truncate">{safeTechName}/</span>
                </div>
                {fileList.map((filePath) => (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => setSelectedFile(filePath)}
                    className={`w-full text-left flex items-center gap-2 px-2 py-1.5 rounded text-xs font-mono transition-colors ${
                      activeScaffoldFile === filePath
                        ? 'bg-[#714B67]/10 text-[#714B67] font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{filePath}</span>
                  </button>
                ))}
              </div>

              <div className="md:col-span-8">
                <CodeBlock
                  code={scaffoldFiles[activeScaffoldFile].content}
                  language={scaffoldFiles[activeScaffoldFile].language}
                  filename={`${safeTechName}/${activeScaffoldFile}`}
                  label="Generated v20 File"
                  variant="engineered"
                />
              </div>
            </div>

            <CodeBlock
              code={`odoo-bin -d odoo20_dev -i ${safeTechName} --test-tags /${safeTechName} --stop-after-init`}
              language="bash"
              label="Install & Verify Command"
              variant="command"
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
}
