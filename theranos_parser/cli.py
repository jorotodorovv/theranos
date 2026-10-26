"""Command line interface for Theranos trial evidence parser."""

from __future__ import annotations

import argparse
import sys
import urllib.parse
from pathlib import Path
from typing import List
from theranos_parser.pipeline import EvidencePipeline


def resolve_input_path(raw_path_str: str) -> Path:
    """Decodes URL-encoded paths (e.g. %20 for spaces) and strips file:// schemes."""
    decoded = urllib.parse.unquote(raw_path_str.strip())
    if decoded.startswith("file://"):
        decoded = decoded[7:]
    return Path(decoded)


def expand_inputs(raw_inputs: List[str]) -> List[Path]:
    """Expands input paths; if a directory is passed, recursively collects all .pdf and Excel files."""
    files: List[Path] = []
    for inp in raw_inputs:
        p = resolve_input_path(inp)
        if not p.exists():
            print(f"Error: path not found: {p}", file=sys.stderr)
            continue
        if p.is_dir():
            for ext in ("*.pdf", "*.xls", "*.xlsx", "*.xlsm"):
                files.extend(sorted(p.rglob(ext)))
        else:
            files.append(p)
    return sorted(files)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Parse Theranos trial evidence PDFs, spreadsheets, and text extracts into normalized chronological JSON."
    )
    parser.add_argument(
        "inputs",
        nargs="*",
        help="Path(s) to PDF/Excel files, directories of exhibits, text extracts, or '-' for stdin",
    )
    parser.add_argument(
        "-o",
        "--output",
        help="Path to output JSON file (default: stdout)",
    )
    parser.add_argument(
        "--exhibit",
        help="Override trial exhibit identifier (e.g. 'Trial Exh. 5387A')",
    )
    parser.add_argument(
        "--raw",
        action="store_true",
        help="Treat input files as raw text dumps instead of PDFs",
    )
    parser.add_argument(
        "--no-ocr",
        action="store_true",
        help="Disable automatic Tesseract OCR fallback on scanned PDF pages",
    )

    args = parser.parse_args()
    pipeline = EvidencePipeline(enable_ocr=not args.no_ocr)
    all_items = []

    if not args.inputs or (len(args.inputs) == 1 and args.inputs[0] == "-"):
        raw_text = sys.stdin.read()
        items = pipeline.parse_raw_text(
            raw_text, exhibit=args.exhibit or "Trial Exh. Stdin"
        )
        all_items.extend(items)
    else:
        input_files = expand_inputs(args.inputs)
        for path in input_files:
            suffix = path.suffix.lower()
            if args.raw or suffix in [".txt", ".log", ".csv", ".tsv"]:
                with open(path, "r", encoding="utf-8", errors="replace") as f:
                    text_content = f.read()
                items = pipeline.parse_raw_text(
                    text_content, exhibit=args.exhibit or f"Trial Exh. {path.stem}"
                )
                all_items.extend(items)
            elif suffix == ".pdf":
                items = pipeline.parse_pdf(path, fallback_exhibit=args.exhibit)
                all_items.extend(items)
            elif suffix in [".xls", ".xlsx", ".xlsm"]:
                items = pipeline.parse_spreadsheet(path, fallback_exhibit=args.exhibit)
                all_items.extend(items)
            else:
                with open(path, "r", encoding="utf-8", errors="replace") as f:
                    text_content = f.read()
                items = pipeline.parse_raw_text(
                    text_content, exhibit=args.exhibit or f"Trial Exh. {path.stem}"
                )
                all_items.extend(items)

    sorted_items = pipeline.normalize_and_sort(all_items)
    json_result = pipeline.to_json(sorted_items)

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json_result, encoding="utf-8")
        print(
            f"Normalized {len(sorted_items)} records written to {out_path}",
            file=sys.stderr,
        )
    else:
        print(json_result)


if __name__ == "__main__":
    main()
