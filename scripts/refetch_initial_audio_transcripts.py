#!/usr/bin/env python3
"""
Refetches and transcribes audio exhibits for the Theranos trial timeline.

Generic audio refetch CLI: dynamically discovers audio exhibit cards from Neon PostgreSQL,
downloads audio from Cloudflare R2, transcribes speech using Gemini multimodal AI,
and syncs verbatim speaker turns directly to the database.

Delegates directly to scripts/refetch_audio_transcripts.py.
"""

import sys
from pathlib import Path

project_root = Path(__file__).resolve().parent.parent
if str(project_root) not in sys.path:
    sys.path.insert(0, str(project_root))

from scripts.refetch_audio_transcripts import main, refetch_audio_exhibits

if __name__ == "__main__":
    main()
