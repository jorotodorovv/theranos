"""Data models for Theranos trial evidence parser."""

from __future__ import annotations

from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class ChannelType(str, Enum):
    IMESSAGE = "imessage"
    EMAIL = "email"
    DOCUMENT = "document"
    NEWS = "news"


class TrackType(str, Enum):
    PRIVATE_REALITY = "private_reality"
    PUBLIC_REPRESENTATION = "public_representation"
    REGULATORY = "regulatory"


class Actors(BaseModel):
    from_actor: str = Field(alias="from", description="Sender or author")
    to: List[str] = Field(default_factory=list, description="List of recipients")

    class Config:
        populate_by_name = True


class Provenance(BaseModel):
    exhibit: str = Field(description="Trial exhibit identifier, e.g. Trial Exh. 5387A")
    page: int = Field(default=1, description="1-indexed page number in the source exhibit")


class TrialEvidenceItem(BaseModel):
    timestamp_utc: str = Field(
        description="ISO-8601 UTC timestamp YYYY-MM-DDTHH:MM:SSZ"
    )
    display_time: str = Field(
        description="Human readable display time MMM DD, YYYY • HH:MM AM/PM"
    )
    channel: ChannelType = Field(description="Communication or document channel")
    track: TrackType = Field(description="Narrative track")
    actors: Actors = Field(description="Sender and recipients")
    title: str = Field(description="Short 3-6 word summary")
    quote: Optional[str] = Field(
        default=None, description="Damning/key single quote, or null"
    )
    provenance: Provenance = Field(description="Trial exhibit and page provenance")
    tags: List[str] = Field(default_factory=list, description="Categorization tags")

    class Config:
        populate_by_name = True
