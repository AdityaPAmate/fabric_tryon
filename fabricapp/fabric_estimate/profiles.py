"""Editable planning assumptions, NOT a tailor-validated measurement dataset.

All lengths are centimetres. Rectangular piece envelopes deliberately avoid
pretending to solve a tailor's nesting/marker problem. Keep calibration here,
separate from image/video garment builders. See docs/fabric_estimation.md.
"""

BODY_PROFILES = {
    # chest / height (only when chest is absent), approximate belly / chest
    "slim": (0.52, 0.94),
    "regular": (0.57, 1.00),
    "broad_shoulders": (0.57, 1.00),
    "small_tummy": (0.57, 1.08),
    "heavy_tummy": (0.60, 1.20),
    "heavy_build": (0.65, 1.12),
}

BODY_ALIASES = {"trim": "regular", "plus": "heavy_build"}

TOP_PROFILES = {
    # body length / height, wearing ease around torso, collar/cuff reserve
    "shirt": {"length": 0.43, "ease": 12, "reserve": 20},
    "kurta": {"length": 0.60, "ease": 16, "reserve": 20},
    "kurti_pant": {"length": 0.58, "ease": 16, "reserve": 15},
}

SUPPORTED_GARMENTS = ("shirt", "kurta", "pant", "kurti_pant")
SUPPORTED_KURTA_STYLES = ("plain", "pathani")

# An explicit provisional range for unmeasured shape / non-optimal layouts.
# These are planning margins, NOT statistical confidence intervals.
MEASURED_CHEST_MARGIN_CM = 2
INFERRED_CHEST_MARGIN_CM = 10
PURCHASE_INCREMENT_M = 0.25
SELVEDGE_RESERVE_CM = 4
