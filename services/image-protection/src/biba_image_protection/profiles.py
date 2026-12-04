"""BiBae watermark profiles.

The ranges are brand defaults, not claims about an industry standard.  They are
kept in one place so every channel uses the same policy and can be reviewed.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal

ProfileId = Literal["editorial", "ecommerce", "social"]
VisibleMode = Literal["auto", "omit"]
FallbackMode = Literal["extend-canvas", "manual-review"]


@dataclass(frozen=True, slots=True)
class RatioRange:
    minimum: float
    default: float
    maximum: float

    def contains(self, value: float) -> bool:
        return self.minimum <= value <= self.maximum


@dataclass(frozen=True, slots=True)
class WatermarkProfile:
    id: ProfileId
    label: str
    logo_width: RatioRange
    opacity: RatioRange
    edge_margin: RatioRange
    allow_visible_omit: bool
    omit_requires_campaign_approval: bool
    fallback: FallbackMode = "extend-canvas"
    invisible_watermark: bool = True
    avoid_protected_regions: bool = True

    def as_dict(self) -> dict[str, object]:
        return asdict(self)


PROFILES: dict[ProfileId, WatermarkProfile] = {
    "editorial": WatermarkProfile(
        id="editorial",
        label="Editorial / Luxury",
        logo_width=RatioRange(0.05, 0.055, 0.06),
        opacity=RatioRange(0.20, 0.22, 0.25),
        edge_margin=RatioRange(0.04, 0.045, 0.05),
        allow_visible_omit=True,
        omit_requires_campaign_approval=False,
    ),
    "ecommerce": WatermarkProfile(
        id="ecommerce",
        label="E-commerce",
        logo_width=RatioRange(0.06, 0.07, 0.08),
        opacity=RatioRange(0.25, 0.30, 0.35),
        edge_margin=RatioRange(0.03, 0.04, 0.05),
        allow_visible_omit=True,
        omit_requires_campaign_approval=False,
    ),
    "social": WatermarkProfile(
        id="social",
        label="Social Media",
        logo_width=RatioRange(0.08, 0.09, 0.10),
        opacity=RatioRange(0.30, 0.35, 0.40),
        edge_margin=RatioRange(0.04, 0.05, 0.06),
        allow_visible_omit=True,
        omit_requires_campaign_approval=True,
    ),
}


def get_profile(profile_id: str) -> WatermarkProfile:
    try:
        return PROFILES[profile_id]  # type: ignore[index]
    except KeyError as exc:
        choices = ", ".join(sorted(PROFILES))
        raise ValueError(
            f"Unknown profile {profile_id!r}; choose one of: {choices}"
        ) from exc


def can_omit_visible(profile: WatermarkProfile, campaign_approved: bool) -> bool:
    if not profile.allow_visible_omit:
        return False
    if profile.omit_requires_campaign_approval and not campaign_approved:
        return False
    return True
