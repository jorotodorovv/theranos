"""Base parser interface for Theranos trial documents."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import List, Dict, Any
from theranos_parser.models import TrialEvidenceItem


class BaseParser(ABC):
    """Abstract base class for trial document and record parsers."""

    @abstractmethod
    def can_parse(self, text: str, tables: List[List[List[str | None]]]) -> bool:
        """Determines if this parser is suitable for the given page or document."""
        pass

    @abstractmethod
    def parse(
        self,
        text: str,
        tables: List[List[List[str | None]]],
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        """Parses extracted text and tables into normalized TrialEvidenceItem records."""
        pass
