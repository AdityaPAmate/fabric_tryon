"""Small deterministic envelope-layout estimator. No DB, files or providers."""

from math import ceil, floor

from .profiles import (
    BODY_PROFILES, INFERRED_CHEST_MARGIN_CM, MEASURED_CHEST_MARGIN_CM,
    PURCHASE_INCREMENT_M, SELVEDGE_RESERVE_CM, TOP_PROFILES,
)


def _rows(width, piece_width, piece_length, count):
    per_row = floor(width / piece_width)
    if per_row < 1:
        raise ValueError(
            "Fabric is too narrow for this estimated body size. "
            "Choose wider fabric or consult a tailor."
        )
    return ceil(count / per_row) * piece_length


def _layout_cm(data, chest):
    """Two torso envelopes, two sleeve envelopes, or four trouser envelopes."""
    height = data["height_cm"]
    body = data["body_type"]
    _, belly_ratio = BODY_PROFILES[body]
    width = data["fabric_width_inches"] * 2.54 - SELVEDGE_RESERVE_CM
    girth = max(chest, chest * belly_ratio)
    broad = data["broad_shoulders"] or body == "broad_shoulders"
    garment = data["garment_type"]
    parts = []
    if garment in TOP_PROFILES:
        profile = TOP_PROFILES[garment]
        # Four cm per envelope includes approximate side seam room.
        panel_width = (girth + profile["ease"]) / 2 + 4 + (3 if broad else 0)
        panel_length = height * profile["length"] + 6
        if data.get("garment_style") == "pathani":
            panel_length += 5
        sleeve_length = height * (0.34 if data["sleeve"] == "full" else 0.18) + 5
        sleeve_width = chest * 0.32 + 8 + (3 if broad else 0)
        top = (_rows(width, panel_width, panel_length, 2)
               + _rows(width, sleeve_width, sleeve_length, 2)
               + profile["reserve"])
        parts.append(("kurti" if garment == "kurti_pant" else garment, top))
    if garment in ("pant", "kurti_pant"):
        # Hip/waist were not measured: disclose this assumption in the result.
        hip = max(chest * 1.08, girth)
        pant = _rows(width, (hip + 12) / 4 + 4, height * 0.60 + 6, 4) + 10
        parts.append(("pant", pant))
    return parts


def _round_up(metres):
    return round(ceil(round(metres / PURCHASE_INCREMENT_M, 8)) * PURCHASE_INCREMENT_M, 2)


def estimate_fabric(data):
    chest = data.get("chest_inches")
    measured = chest is not None
    chest_cm = chest * 2.54 if measured else data["height_cm"] * BODY_PROFILES[data["body_type"]][0]
    margin = MEASURED_CHEST_MARGIN_CM if measured else INFERRED_CHEST_MARGIN_CM
    lower = _layout_cm(data, chest_cm - margin)
    upper = _layout_cm(data, chest_cm + margin)
    components = []
    for (name, low), (_, high) in zip(lower, upper):
        components.append({
            "garment": name,
            "min_metres": _round_up(low / 100),
            "max_metres": _round_up((high + (15 if measured else 45)) / 100),
        })
    low = round(sum(p["min_metres"] for p in components), 2)
    high = round(sum(p["max_metres"] for p in components), 2)
    notes = [
        "Provisional geometric estimate; not calibrated against tailor cutting records.",
        "Standard adult proportions, regular fit and plain, non-directional fabric assumed.",
        "Seam/hem room and a planning reserve are included; rounded up to 0.25 m.",
        "Shrinkage, matching checks/stripes, embroidery panels and lining are not included.",
    ]
    if not measured:
        notes.append("Chest was estimated from height and body type. Enter chest for a more informed range.")
    if data["garment_type"] in ("pant", "kurti_pant"):
        notes.append("Waist and hip are unmeasured; trouser quantity has additional shape uncertainty.")
    if data["garment_type"] == "kurti_pant":
        notes.append("Kurti and straight pant only, using the same fabric width; no dupatta.")
    return {
        "garment_type": data["garment_type"],
        "fabric_width_inches": data["fabric_width_inches"],
        "estimated_fabric": {"min_metres": low, "max_metres": high},
        "estimate_type": "rough",
        "chest_source": "provided" if measured else "estimated",
        "components": components,
        "message": "Approximate purchase range only. Confirm the final quantity with your tailor before buying.",
        "assumptions": notes,
    }
