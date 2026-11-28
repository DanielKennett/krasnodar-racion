"""Build self-contained GitHub Pages files from the frontend and public store data."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import retail_five
import retail_magnit


def write_json(path, payload):
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def build(target):
    frontend = ROOT / "dist"
    target = target.resolve()
    if target.is_relative_to(frontend) or target == ROOT or (target.exists() and any(target.iterdir())):
        raise ValueError("Choose a new or empty output directory outside dist.")
    target.mkdir(parents=True, exist_ok=True)
    # Limit public files to browser code, assets and attributed source licenses.
    patterns = ("*.js", "*.css", "assets/**/*.woff2", "assets/**/*.webp", "assets/**/*.svg",
                "assets/**/*.css", "assets/food/credits.html", "assets/fonts/*OFL.txt", "assets/icons/*LICENSE.txt")
    for pattern in patterns:
        for src in sorted(frontend.glob(pattern)):
            dst = target / src.relative_to(frontend)
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)

    def versioned(asset):
        digest = hashlib.sha256((target / asset).read_bytes()).hexdigest()[:12]
        return f"{asset}?v={digest}"

    # The quiz and its workers must run the same planner after a deployment.
    for worker in target.glob("*-worker.js"):
        source = worker.read_text(encoding="utf-8")
        source = re.sub(r"""(["'])([\w-]+\.js)\1""", lambda m: f'"{versioned(m[2])}"', source)
        worker.write_text(source, encoding="utf-8")
    for script in target.glob("*.js"):
        source = script.read_text(encoding="utf-8")
        updated = re.sub(r"""new Worker\((["'])([\w-]+-worker\.js)\1\)""",
                         lambda m: f'new Worker("{versioned(m[2])}")', source)
        if updated != source:
            script.write_text(updated, encoding="utf-8")

    html = (frontend / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'\b(src|href)="([\w./-]+\.(?:js|css))"',
                  lambda m: f'{m[1]}="{versioned(m[2])}"', html)
    html = html.replace("<html ", '<html data-hosting="static" ', 1)
    if 'data-hosting="static"' not in html or "<head>" not in html:
        raise ValueError("Missing HTML document root or head.")
    (target / "index.html").write_text(html, encoding="utf-8")
    (target / "racion").mkdir()
    alias = html.replace("<head>", '<head>\n    <base href="../" />', 1)
    (target / "racion" / "index.html").write_text(alias, encoding="utf-8")
    (target / ".nojekyll").touch()

    catalogs = target / "catalogs"
    catalogs.mkdir()
    for store, branches in (("magnit", retail_magnit.branches()), ("five", retail_five.branches())):
        write_json(catalogs / f"branches-{store}.json", branches)
        for branch in branches:
            code = branch["id"]
            if store == "magnit":
                source = ROOT / "retail-data" / f"magnit-{code}.json"
                catalog = json.loads(source.read_text(encoding="utf-8"))
                if not catalog.get("checkedAt") or not catalog.get("products"):
                    raise ValueError(f"Missing dated Magnit products for {code}")
            else:
                # Branch-specific manual prices or receipts on this computer are private.
                catalog = retail_five.get_catalog(code, include_saved=False)
            if catalog["store"] != store or catalog["branch"] != code or catalog["address"] != branch["address"]:
                raise ValueError(f"Catalog does not match {store}/{code}")
            catalog["live"] = False
            write_json(catalogs / f"{store}-{code}.json", catalog)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New or empty directory for the site")
    build(parser.parse_args().output)
