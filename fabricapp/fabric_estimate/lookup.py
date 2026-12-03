"""Small table lookup only; no seam formula, body inference or AI work."""
from decimal import Decimal, ROUND_CEILING

from .lookup_profiles import LOOKUP_PROFILES
from .profiles import EXTRA_PURCHASE_MARGIN_M, INCH_CM, PURCHASE_INCREMENT_M


def _review(message):
    return {"status": "needs_tailor_review", "estimated_fabric": None,
            "reference_fabric": None, "message": message}


def lookup_fabric(data):
    profile_id = data["lookup_profile"]
    profile = LOOKUP_PROFILES[profile_id]
    if data["garment_type"] != profile["garment_type"]:
        return _review("No lookup table for this garment yet. The shirt table is not used for other garments.")
    if data["fabric_pattern"] == "patterned":
        return _review("Matching checks/stripes, borders or directional prints need extra fabric and their own layout.")
    group = profile["groups"][data["body_group"]]
    width = data.get("fabric_width_cm")
    width_inches = data.get("fabric_width_inches")
    assumed_width = width is None and width_inches is None
    actual_width = (Decimal(str(width)) if width is not None else
                    Decimal(str(width_inches)) * INCH_CM if width_inches is not None else
                    Decimal(str(profile["default_width_cm"])))
    # Never pick a chart row wider than the actual cloth; never interpolate.
    usable_rows = [row for row in group["fabric_metres"] if Decimal(row) <= actual_width]
    if not usable_rows:
        return _review("Fabric is narrower than this chart's minimum 115 cm. No quantity is extrapolated.")
    chart_width = max(usable_rows)
    sizes = group["sizes"]
    height = Decimal(str(data["height_cm"]))
    chest = data.get("chest_inches")
    selected = None
    if chest is not None:
        chest_cm = Decimal(str(chest)) * INCH_CM
        if chest_cm < Decimal(str(sizes[0][1])) or chest_cm > Decimal(str(sizes[-1][1])):
            return _review("Chest is outside this pattern group's published size chart. No guessed size or quantity.")
        selected = next(row for row in sizes if Decimal(str(row[1])) >= chest_cm)
        if height > Decimal(str(selected[2])):
            return _review("Height exceeds the selected reference size's published height. Length adjustments need review.")
    elif height > max(Decimal(str(row[2])) for row in sizes):
        return _review("Height exceeds this group's published reference heights. No guessed length adjustment.")
    published = Decimal(group["fabric_metres"][chart_width])
    planning = ((published + EXTRA_PURCHASE_MARGIN_M) / PURCHASE_INCREMENT_M
                ).to_integral_value(rounding=ROUND_CEILING) * PURCHASE_INCREMENT_M
    return {
        # Always reference-only until our own cut and actual layout are validated.
        "status": "reference_only", "estimate_type": "pattern_lookup",
        "estimated_fabric": None,
        "reference_fabric": {"published_metres": float(published), "planning_metres": float(planning)},
        "calculation": {"published_metres": float(published),
                        "extra_purchase_margin_metres": float(EXTRA_PURCHASE_MARGIN_M),
                        "round_up_increment_metres": float(PURCHASE_INCREMENT_M)},
        "profile": profile_id, "body_group": data["body_group"],
        "reference_size": selected[0] if selected else None,
        "fabric_width_cm": float(actual_width), "chart_width_cm": chart_width,
        "width_source": "assumed" if assumed_width else "provided",
        "source": {"title": profile["title"], "url": profile["source_url"], "chart_url": profile["chart_url"]},
        "message": "Published Fairfield pattern reference, not a personalised purchase recommendation. "
                   "Confirm your cut, measurements and actual fabric width with a tailor before buying.",
        "assumptions": [
            "Applies to this named shirt pattern only; no equivalence to all generated shirts or kurtas is claimed.",
            "Uses the requested body group (average by default), not a photo prediction or silhouette multiplier.",
            "Chest is matched upward to a reference size when provided; height is a review guard, not a fit guarantee.",
            "Published quantities cover main fabric; interfacing, matching and unquantified shrinkage are separate.",
            "Planning stock adds 0.25 m and rounds upward to 0.25 m as our purchase policy, not publisher data.",
        ] + (["Width is unknown: 150 cm is explicitly assumed. Different actual width can change the quantity."]
             if assumed_width else []),
    }
