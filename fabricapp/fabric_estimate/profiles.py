"""Source facts and purchase policy, kept separate from all AI prompts.
SCERT Kerala, Fashion and Apparel Designing, second year (2016).
No height-to-body proportions or invented size multipliers.
"""
from decimal import Decimal

BODY_PROFILES = (
    "slim", "regular", "broad_shoulders", "small_tummy", "heavy_tummy", "heavy_build",
)
BODY_ALIASES = {"trim": "regular", "plus": "heavy_build"}
SUPPORTED_GARMENTS = ("shirt", "kurta", "pant", "kurti_pant")
SUPPORTED_KURTA_STYLES = ("plain", "pathani")
INCH_CM = Decimal("2.54")
SOURCE_URL = "https://scert.kerala.gov.in/wp-content/uploads/2020/06/12-fashion%20and%20apparel.pdf"
SOURCE_PROFILES = {
    "shirt": {"printed_page": 88, "section": "3.6.3 - Estimation of Cloth", "draft_page": 81},
    "kurta": {"printed_page": 94, "section": "3.6.4 - Estimation of Cloth", "draft_page": 91},
}
# Formula/width values explicitly published in the two estimation exercises.
SOURCE_LENGTH_COUNT = Decimal("2")
SOURCE_ALLOWANCE_INCHES = Decimal("4")
SOURCE_FABRIC_WIDTH_INCHES = Decimal("36")
SHIRT_DRAFT_EXTRA_INCHES = Decimal("4")  # p81, front/back draft 0-2.
KURTA_HEM_EXTRA_INCHES = Decimal("4")  # p91, quarter-chest hem width.

# Retail purchase policy requested by the owner, NOT source-derived tailoring
# coefficients or a guarantee against shortage. Clearly disclosed in output.
EXTRA_PURCHASE_MARGIN_M = Decimal("0.25")
PURCHASE_INCREMENT_M = Decimal("0.25")
