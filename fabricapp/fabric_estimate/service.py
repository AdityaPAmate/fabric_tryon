"""Measured-input source formula with conservative scope; no invented sizes."""
from decimal import Decimal, ROUND_CEILING

from .profiles import (
    EXTRA_PURCHASE_MARGIN_M, INCH_CM, PURCHASE_INCREMENT_M, SOURCE_ALLOWANCE_INCHES,
    SOURCE_FABRIC_WIDTH_INCHES, SOURCE_LENGTH_COUNT, SOURCE_PROFILES, SOURCE_URL,
    SHIRT_DRAFT_EXTRA_INCHES, KURTA_HEM_EXTRA_INCHES,
)


def _decimal(value):
    return Decimal(str(value))


def _no_quantity(status, message, missing=()):
    return {"status": status, "estimated_fabric": None,
            "message": message, "missing_fields": list(missing)}


def estimate_fabric(data):
    garment = data["garment_type"]
    if garment == "kurta" and data.get("garment_style") != "plain":
        return _no_quantity(
            "needs_tailor_review",
            "The verified kurta rule covers only the basic straight kurtha in SCERT "
            "section 3.6.4. Pathani and other cuts need their own pattern/layout; "
            "the plain-kurta quantity is not reused.",
        )
    if garment not in SOURCE_PROFILES:
        return _no_quantity(
            "needs_tailor_review",
            "This cut/set has no verified automatic rule here. Trousers need their "
            "own waist/hip and cutting layout; shirt rules are not substituted.",
        )
    if data["body_type"] not in ("slim", "regular") or data["broad_shoulders"]:
        return _no_quantity(
            "needs_tailor_review",
            "This body profile needs actual waist/hip/shoulder and pattern review. "
            "There is no verified multiplier for this silhouette; no quantity was guessed.",
        )
    missing = [name for name in ("chest_inches", "garment_length_cm", "sleeve_length_cm")
               if data.get(name) is None]
    if missing:
        return _no_quantity(
            "needs_measurements",
            ("For this kurta, enter actual chest circumference, full kurta length "
             "and the intended sleeve length. The source example is not your size. "
             "Height/body type will not replace these measurements.") if garment == "kurta" else (
                "Enter the missing measurements. Height/body type alone cannot reliably "
                "determine chest, garment length or sleeve length."
            ), missing,
        )
    if data["fabric_pattern"] != "plain" or not data["pre_shrunk"]:
        return _no_quantity(
            "needs_fabric_details" if data["fabric_pattern"] == "unspecified" else "needs_tailor_review",
            "Automatic calculation covers plain fabric already pre-washed/pre-shrunk "
            "as appropriate for that material. Unknown shrinkage, matching prints, checks, "
            "stripes, borders or directional cloth need supplier/tailor review.",
        )
    chest = _decimal(data["chest_inches"])
    width = _decimal(data["fabric_width_inches"])
    # Necessary width checks from source drafts, NOT a proof of marker fit:
    # shirt p81: chest/2 + 4 inches; kurta p91 hem: (chest/4 + 4) on fold.
    draft_width = (chest / 2 + SHIRT_DRAFT_EXTRA_INCHES) if garment == "shirt" else (
        2 * (chest / 4 + KURTA_HEM_EXTRA_INCHES)
    )
    if draft_width > SOURCE_FABRIC_WIDTH_INCHES or width < SOURCE_FABRIC_WIDTH_INCHES:
        return _no_quantity(
            "needs_tailor_review",
            "The draft does not fit the published width basis. A separate cutting "
            "layout is needed; wider fabric does not justify an invented discount.",
        )
    length = _decimal(data["garment_length_cm"])
    sleeve = _decimal(data["sleeve_length_cm"])
    source_metres = (SOURCE_LENGTH_COUNT * length + sleeve + SOURCE_ALLOWANCE_INCHES * INCH_CM) / 100
    recommended = ((source_metres + EXTRA_PURCHASE_MARGIN_M) / PURCHASE_INCREMENT_M
                   ).to_integral_value(rounding=ROUND_CEILING) * PURCHASE_INCREMENT_M
    profile = SOURCE_PROFILES[garment]
    return {
        "status": "estimated", "garment_type": garment,
        "fabric_width_inches": data["fabric_width_inches"],
        "estimated_fabric": {"recommended_metres": float(recommended)},
        "estimate_type": "source_based", "chest_source": "provided",
        "calculation": {
            "source_formula_metres": float(source_metres),
            "extra_purchase_margin_metres": float(EXTRA_PURCHASE_MARGIN_M),
            "round_up_increment_metres": float(PURCHASE_INCREMENT_M),
        },
        "source": {
            "title": "SCERT Kerala - Fashion and Apparel Designing (2016)",
            "url": SOURCE_URL + "#page=" + str(profile["printed_page"]),
            "section": profile["section"], "printed_page": profile["printed_page"],
            "formula": "2 x garment length + sleeve length + 4 inches",
        },
        "message": "Recommended planning quantity, rounded upward. Confirm the "
                   "actual cutting layout with your tailor before purchase; no zero-shortage guarantee.",
        "assumptions": [
            "Measured lengths for a basic straight cut, plain pre-shrunk fabric and the declared body profile.",
            "The 36-inch source basis is retained; no discount for a wider supplied width.",
            "An extra 0.25 m and upward 0.25 m rounding are purchase policy, not government tailoring data.",
            "No lining, dupatta, special trims, embroidery placement or design changes are included.",
        ],
    }
