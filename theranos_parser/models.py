"""Data models for Theranos trial evidence parser."""

from __future__ import annotations

from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ChannelType(str, Enum):
    IMESSAGE = "imessage"
    EMAIL = "email"
    DOCUMENT = "document"
    NEWS = "news"
    AUDIO = "audio"


class TrackType(str, Enum):
    PRIVATE_REALITY = "private_reality"
    PUBLIC_REPRESENTATION = "public_representation"
    REGULATORY = "regulatory"


class Actors(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_actor: str = Field(alias="from", description="Sender or author")
    to: List[str] = Field(default_factory=list, description="List of recipients")


class EvidenceAttachment(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    filename: str = Field(description="Attachment filename")
    url: str = Field(description="Relative or blob URL to the attachment")
    type: Optional[str] = Field(
        default=None, description="File extension/type e.g. xls, xlsx, xlsm, pdf"
    )
    size: Optional[str] = Field(
        default=None, description="Human-readable file size e.g. 629 KB"
    )


class Provenance(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    exhibit: str = Field(description="Trial exhibit identifier, e.g. Trial Exh. 5387A")
    page: int = Field(default=1, description="1-indexed page number in the source exhibit")
    filename: Optional[str] = None
    bates: Optional[str] = None
    audio_file: Optional[str] = None
    audio_url: Optional[str] = None


class TrialEvidenceItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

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
    audio_file: Optional[str] = Field(
        default=None, description="Source WAV filename if audio exhibit"
    )
    audio_url: Optional[str] = Field(
        default=None, description="Audio blob URL or placeholder"
    )
    audio_duration: Optional[str] = Field(
        default=None, description="Audio clip duration (MM:SS) if audio exhibit"
    )
    transcript: Optional[str] = Field(
        default=None, description="Full verbatim transcript text"
    )
    topics: List[str] = Field(
        default_factory=list, description="Key topics covered in the clip"
    )
    image: Optional[str] = Field(
        default=None, description="Exhibit image or photograph URL"
    )
    attachment: Optional[EvidenceAttachment] = Field(
        default=None, description="Primary attachment metadata if present"
    )
