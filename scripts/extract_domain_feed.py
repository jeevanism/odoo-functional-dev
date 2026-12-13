#!/usr/bin/env python3
"""Extract an LLM-ready Markdown dossier and interactive UI flow JSON from Odoo 20.0 CE."""

from __future__ import annotations

import ast
import csv
import json
import sys
from pathlib import Path
from typing import Any

WEBSITE_ROOT = Path(__file__).resolve().parent.parent
ODOO_REF_ROOT = WEBSITE_ROOT.parent / "odoo-20.0-ref"
AI_FEEDS_DIR = WEBSITE_ROOT / "ai-feeds"
GENERATED_DATA_DIR = WEBSITE_ROOT / "odoo-techno-functional-tutorial" / "src" / "data" / "generated"

RELATIONAL_FIELD_TYPES = {"Many2one", "One2many", "Many2many"}


def _eval_string_or_list(node: ast.AST | None) -> list[str]:
    if node is None:
        return []
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return [node.value]
    if isinstance(node, (ast.List, ast.Tuple)):
        return [
            elt.value
            for elt in node.elts
            if isinstance(elt, ast.Constant) and isinstance(elt.value, str)
        ]
    return []


def _format_signature(fn: ast.FunctionDef) -> str:
    args = [a.arg for a in fn.args.posonlyargs]
    if fn.args.posonlyargs:
        args.append("/")
    args.extend(a.arg for a in fn.args.args)
    if fn.args.vararg:
        args.append(f"*{fn.args.vararg.arg}")
    elif fn.args.kwonlyargs:
        args.append("*")
    args.extend(a.arg for a in fn.args.kwonlyargs)
    if fn.args.kwarg:
        args.append(f"**{fn.args.kwarg.arg}")
    return f"def {fn.name}({', '.join(args)})"


def _extract_field_info(stmt: ast.Assign) -> dict[str, Any] | None:
    if len(stmt.targets) != 1 or not isinstance(stmt.targets[0], ast.Name):
        return None
    if not isinstance(stmt.value, ast.Call):
        return None

    func = stmt.value.func
    field_type = None
    if isinstance(func, ast.Attribute) and isinstance(func.value, ast.Name) and func.value.id == "fields":
        field_type = func.attr
    if not field_type:
        return None

    kw = {k.arg: k.value for k in stmt.value.keywords if k.arg}
    is_relational = field_type in RELATIONAL_FIELD_TYPES
    has_perf_flag = any(flag in kw for flag in ("compute", "store", "index", "check_company"))
    if not (is_relational or has_perf_flag):
        return None

    comodel = None
    if is_relational:
        if stmt.value.args and isinstance(stmt.value.args[0], ast.Constant) and isinstance(stmt.value.args[0].value, str):
            comodel = stmt.value.args[0].value
        elif "comodel_name" in kw and isinstance(kw["comodel_name"], ast.Constant):
            comodel = kw["comodel_name"].value

    flags = []
    for flag in ("compute", "store", "index", "check_company"):
        if flag in kw:
            flags.append(f"{flag}={ast.unparse(kw[flag])}")

    return {
        "name": stmt.targets[0].id,
        "type": field_type,
        "comodel": comodel,
        "flags": flags,
        "line": stmt.lineno,
    }


def extract_domain(config_path: Path) -> tuple[str, dict[str, Any]]:
    config = json.loads(config_path.read_text(encoding="utf-8"))
    target_models = set(config["models"])
    hook_prefixes = tuple(config["hookPrefixes"])

    model_defs: list[dict[str, Any]] = []
    method_index: dict[tuple[str, str, str], dict[str, Any]] = {}
    ir_access_rows: list[dict[str, str]] = []
    test_files: list[str] = []

    for addon in config["addons"]:
        addon_dir = ODOO_REF_ROOT / "addons" / addon
        models_dir = addon_dir / "models"
        if models_dir.is_dir():
            for py_file in sorted(models_dir.glob("*.py")):
                if py_file.name == "__init__.py":
                    continue
                rel_path = py_file.relative_to(ODOO_REF_ROOT).as_posix()
                tree = ast.parse(py_file.read_text(encoding="utf-8"), filename=rel_path)

                for node in tree.body:
                    if not isinstance(node, ast.ClassDef):
                        continue

                    name_vals: list[str] = []
                    inherit_vals: list[str] = []
                    fields_found: list[dict[str, Any]] = []
                    methods_found: list[dict[str, Any]] = []

                    for stmt in node.body:
                        if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name):
                            target_var = stmt.targets[0].id
                            if target_var == "_name":
                                name_vals.extend(_eval_string_or_list(stmt.value))
                            elif target_var == "_inherit":
                                inherit_vals.extend(_eval_string_or_list(stmt.value))
                            else:
                                f_info = _extract_field_info(stmt)
                                if f_info:
                                    fields_found.append(f_info)
                        elif isinstance(stmt, ast.FunctionDef):
                            doc = ast.get_docstring(stmt) or ""
                            first_doc_line = doc.splitlines()[0].strip() if doc else ""
                            m_info = {
                                "name": stmt.name,
                                "signature": _format_signature(stmt),
                                "line": stmt.lineno,
                                "decorators": [ast.unparse(d) for d in stmt.decorator_list],
                                "doc": first_doc_line,
                            }
                            for m_name in set(name_vals + inherit_vals):
                                method_index[(addon, m_name, stmt.name)] = {
                                    "file": rel_path,
                                    **m_info,
                                }
                            if stmt.name.startswith(hook_prefixes) or stmt.name in hook_prefixes:
                                methods_found.append(m_info)

                    matched_models = sorted(set(name_vals + inherit_vals) & target_models)
                    if matched_models:
                        model_defs.append({
                            "addon": addon,
                            "file": rel_path,
                            "line": node.lineno,
                            "className": node.name,
                            "name": name_vals,
                            "inherit": inherit_vals,
                            "matchedModels": matched_models,
                            "fields": fields_found,
                            "methods": methods_found,
                        })

        access_csv = addon_dir / "security" / "ir.access.csv"
        if access_csv.is_file():
            with access_csv.open(encoding="utf-8") as fh:
                for row in csv.DictReader(fh):
                    if row.get("model_id") in target_models:
                        ir_access_rows.append({"addon": addon, **row})

        tests_dir = addon_dir / "tests"
        if tests_dir.is_dir():
            for test_py in sorted(tests_dir.glob("test_*.py")):
                test_files.append(test_py.relative_to(ODOO_REF_ROOT).as_posix())

    # Enrich flow steps with exact source locations & signatures from odoo-20.0-ref
    enriched_steps: list[dict[str, Any]] = []
    for step in config.get("flowSteps", []):
        lookup_key = (step["addon"], step["model"], step["method"])
        found_method = method_index.get(lookup_key)
        bridge_key = (step["addon"], step["model"], step["bridgeCall"])
        found_bridge = method_index.get(bridge_key)
        if not found_bridge:
            for (a, m, fn_name), info in method_index.items():
                if m == step["model"] and fn_name == step["bridgeCall"]:
                    found_bridge = info
                    break

        enriched_steps.append({
            **step,
            "sourceRef": f"{found_method['file']}:{found_method['line']}" if found_method else None,
            "signature": found_method["signature"] if found_method else None,
            "doc": found_method["doc"] if found_method else "",
            "bridgeSourceRef": f"{found_bridge['file']}:{found_bridge['line']}" if found_bridge else None,
            "bridgeSignature": found_bridge["signature"] if found_bridge else None,
        })

    # Build Markdown dossier for LLM consumption
    md_lines = [
        f"# Odoo 20.0 CE Domain Dossier: {config['title']}",
        "",
        f"> **Business Scenario:** {config['businessScenario']}",
        f"> **Overlapping CE Addons:** `{', '.join(config['addons'])}`",
        f"> **Target Models:** `{', '.join(config['models'])}`",
        "",
        "## 1. End-to-End Flow Hooks (Verified in `odoo-20.0-ref`)",
        "",
    ]
    for step in enriched_steps:
        md_lines.append(f"### {step['label']} (`{step['model']}.{step['method']}()`)")
        md_lines.append(f"- **Business Action:** {step['businessAction']}")
        md_lines.append(f"- **Business State:** {step['businessState']}")
        md_lines.append(f"- **Primary Source:** `{step['sourceRef'] or 'not found'}` — `{step['signature'] or ''}`")
        if step["bridgeSourceRef"]:
            md_lines.append(f"- **Bridge Hook:** `{step['bridgeCall']}()` at `{step['bridgeSourceRef']}`")
        md_lines.append(f"- **Tables Touched:** `{', '.join(step['tablesWritten'])}`")
        md_lines.append("")

    md_lines.extend(["## 2. Model Inheritance & Extension Points", ""])
    for mdef in model_defs:
        md_lines.append(
            f"### `{', '.join(mdef['matchedModels'])}` in `{mdef['addon']}` (`{mdef['file']}:{mdef['line']}` — `class {mdef['className']}`)"
        )
        if mdef["fields"]:
            md_lines.append("- **Key Relational / Indexed / Computed Fields:**")
            for fld in mdef["fields"][:15]:
                comodel = f" -> `{fld['comodel']}`" if fld["comodel"] else ""
                flags = f" [{', '.join(fld['flags'])}]" if fld["flags"] else ""
                md_lines.append(f"  - `{fld['name']}` (`{fld['type']}`{comodel}){flags} *(L{fld['line']})*")
        if mdef["methods"]:
            md_lines.append("- **Key Lifecycle / Hook Methods:**")
            for meth in mdef["methods"][:18]:
                decs = f" (`@{', @'.join(meth['decorators'])}`)" if meth["decorators"] else ""
                doc = f" — {meth['doc']}" if meth["doc"] else ""
                md_lines.append(f"  - `{meth['signature']}`{decs} *(L{meth['line']})*{doc}")
        md_lines.append("")

    md_lines.extend([
        "## 3. Unified `ir.access` Rules in Domain",
        "",
        "| Addon | Rule ID | Model | Group | Operation | Domain |",
        "| --- | --- | --- | --- | --- | --- |",
    ])
    for row in ir_access_rows[:40]:
        domain_txt = (row.get("domain") or "").replace("|", "\\|")
        md_lines.append(
            f"| `{row['addon']}` | `{row['id']}` | `{row['model_id']}` | `{row['group_id/id'] or '(global)'}` | `{row['operation']}` | `{domain_txt}` |"
        )

    md_lines.extend(["", "## 4. Reference CE Test Suites", ""])
    for tf in test_files:
        md_lines.append(f"- `{tf}`")

    flow_json = {
        "slug": config["slug"],
        "title": config["title"],
        "businessScenario": config["businessScenario"],
        "addons": config["addons"],
        "models": config["models"],
        "steps": enriched_steps,
        "irAccessCount": len(ir_access_rows),
        "modelExtensionCount": len(model_defs),
    }
    return "\n".join(md_lines) + "\n", flow_json


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: extract_domain_feed.py <path-to-domain-config.json>", file=sys.stderr)
        return 1

    config_path = Path(sys.argv[1]).resolve()
    md_text, flow_json = extract_domain(config_path)

    AI_FEEDS_DIR.mkdir(parents=True, exist_ok=True)
    GENERATED_DATA_DIR.mkdir(parents=True, exist_ok=True)

    md_out = AI_FEEDS_DIR / f"{flow_json['slug']}.md"
    json_out = GENERATED_DATA_DIR / f"{flow_json['slug']}_flow.json"

    md_out.write_text(md_text, encoding="utf-8")
    json_out.write_text(json.dumps(flow_json, indent=2) + "\n", encoding="utf-8")

    print(f"Wrote LLM dossier: {md_out}")
    print(f"Wrote UI flow JSON: {json_out}")
    print(
        f"Extracted {flow_json['modelExtensionCount']} model class extensions, "
        f"{len(flow_json['steps'])} flow steps, and {flow_json['irAccessCount']} ir.access rules."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
