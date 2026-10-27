#!/usr/bin/env python3
"""Convenience runner for the California Northern District (CAND) trial exhibits sync pipeline."""

import sys
from pathlib import Path

# Ensure root package is in pythonpath
project_root = Path(__file__).resolve().parent.parent
if str(project_root) not in sys.path:
    sys.path.insert(0, str(project_root))

from theranos_parser.cand_pipeline import main

if __name__ == "__main__":
    main()
