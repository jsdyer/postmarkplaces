#!/usr/bin/env python3
"""Build a browser tool using Python's standard library; no network required."""
from records import write_records
from lac import build_cards
from shopfronts import counters, read_archive
from date_puzzles import embed
from import_archive import validate_flags
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")


def metadata(root=ROOT):
    tool = json.loads((root / "tool.json").read_text(encoding="utf-8"))
    required = {"id", "title", "description", "category", "tags", "icon", "url", "source", "hosting", "access", "data_info"}
    if not isinstance(tool, dict) or set(tool) - {"use_cases"} != required | {"result_directory", "dataset"}:
        raise ValueError("tool.json has missing or unknown fields")
    for key in required - {"tags", "data_info"}:
        if not isinstance(tool[key], str) or not tool[key].strip():
            raise ValueError(f"tool.json: {key} must be a nonempty string")
    if not SLUG.fullmatch(tool["id"]) or tool["url"] != f'/{tool["id"]}/' or tool["hosting"] != "project":
        raise ValueError("Use a lowercase tool ID, matching /id/ URL and project hosting")
    if not isinstance(tool["tags"], list) or not all(isinstance(t, str) and t.strip() for t in tool["tags"]):
        raise ValueError("tags must be an array of nonempty strings")
    if tool["access"] != "browser":
        raise ValueError("This starter produces an immediately usable browser tool; use access: browser")
    info = tool["data_info"]
    if (not isinstance(info, dict) or info.get("mode") not in ("snapshot", "live", "local", "reference", "mixed")
            or not isinstance(info.get("detail"), str) or not info["detail"].strip()):
        raise ValueError("Describe the tool's inputs for its homepage card in data_info")
    if tool["result_directory"].get("path") != "records/" or not tool["result_directory"].get("title"):
        raise ValueError("Expected the postal record directory")
    if tool["dataset"].get("file") != "data/edition.json" or tool["dataset"].get("format") != "JSON":
        raise ValueError("Expected the published office histories in JSON format")
    guide = (root / "README.md").read_text(encoding="utf-8")
    begin, end = "<!-- coolcode:guide -->", "<!-- /coolcode:guide -->"
    if guide.count(begin) != 1 or guide.count(end) != 1 or not guide.partition(begin)[2].partition(end)[0].strip() or guide.index(begin) > guide.index(end):
        raise ValueError("Include a practical README note between the coolcode:guide markers")
    source = urlsplit(tool["source"])
    if source.scheme != "https" or not source.hostname or source.username is not None or any(c.isspace() for c in tool["source"]) or "\\" in tool["source"]:
        raise ValueError("source must be an HTTPS URL without credentials or whitespace")
    return tool


def check_saskatoon(offices):
    # The distinct record IDs carry the original opening across each name change.
    for old, new, opened, changed, first, second in [
        (11370, 20064, "1884-10-01", "1902-01-01", "Saskatoon", "Nutana"),
        (20331, 11250, "1900-08-01", "1902-01-01", "West Saskatoon", "Saskatoon"),
        (20064, 4906, "1884-10-01", "1919-07-01", "Nutana", "Saskatoon Sub No.1"),
    ]:
        a, b = offices.get(old), offices.get(new)
        if (not a or not b or a[1:3] != [first, "SK"] or b[1:3] != [second, "SK"]
                or [second, changed] not in a[7] or [first, changed] not in b[6]
                or any(row[5][0][0] != opened for row in (a, b))):
            raise ValueError(f"Review Saskatoon office records {old} and {new}")


def build(root=ROOT):
    tool = metadata(root)
    output = root / "dist"
    if output.is_symlink():
        raise ValueError("dist must not be a symlink")
    web = root / "web"
    if web.is_symlink() or any(p.is_symlink() for p in web.rglob("*")):
        raise ValueError("web/ must not contain symlinks")
    with tempfile.TemporaryDirectory(prefix="coolcode-tool-") as temporary:
        stage = Path(temporary) / "site"
        shutil.copytree(web, stage)
        index = stage / "index.html"
        page = index.read_text(encoding="utf-8")
        for token, key in {"TITLE": "title", "DESCRIPTION": "description", "TOOL_ID": "id", "SOURCE_URL": "source"}.items():
            placeholder = "{{" + token + "}}"
            if placeholder not in page:
                raise ValueError(f"Missing template placeholder: {placeholder}")
            page = page.replace(placeholder, escape(tool[key], quote=True))
        if page.count("{{SHOPFRONTS}}") != 1:
            raise ValueError("Missing postal comparison")
        archive = read_archive(stage / "archive/data")
        flags = (stage / "archive/data/flagged.json").read_bytes()
        if sha256(flags).hexdigest() != archive[0]["assets"].get("flagged.json"):
            raise ValueError("Postal archive checksum changed for flagged.json")
        validate_flags(json.loads(flags), archive[1], archive[0]["counts"])
        check_saskatoon(archive[1])
        page = page.replace("{{SHOPFRONTS}}", counters(stage, archive))
        page = page.replace("{{DATE_PUZZLES}}", embed(stage, archive[1]))
        if re.search(r"\{\{[A-Z_]+\}\}", page):
            raise ValueError("Unresolved template placeholder in web/index.html")
        index.write_text(page, encoding="utf-8")
        write_records(stage)
        build_cards(stage)
        (stage / ".nojekyll").touch()
        if output.exists():
            shutil.rmtree(output)
        shutil.copytree(stage, output)
    print(f'Built dist/ for {tool["id"]}')


if __name__ == "__main__":
    try:
        build()
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Build failed: {exc}")
