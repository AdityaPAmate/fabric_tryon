# Fabric estimator: sourced rules and conservative purchasing

## Simple lookup mode (3 December 2026)

The tester now defaults to `method=lookup`. Existing API clients that omit
`method` still use the unchanged `measured` mode described below.

```text
POST /api/estimate-fabric/ -> estimator serializer -> mode selection
  lookup   -> lookup.py -> lookup_profiles.py (published tables)
  measured -> service.py (existing measurement calculation)
```

This independent endpoint does not call or modify image, catalog or video
generation. New tables belong in the registry; do not add garment rules to
generation prompts. No database, worker, migration or new configuration is needed.

First table: Thread Theory's **Fairfield Button-up Shirt**, not all shirt cuts.
Primary sources: [publisher's product page](https://threadtheory.ca/collections/thread-theory-pdf-patterns/products/fairfield-button-up-shirt-pdf)
and [published size/yardage chart](https://cdn.shopify.com/s/files/1/0371/0101/files/Pattern-Info-FB.jpg?v=1699651686).

| Published group | 115 cm cloth | 150 cm cloth |
| --- | --- | --- |
| Average, XS–XXL | 2.9 m | 2.1 m |
| Larger, M–4XL | 2.9 m | 2.3 m |

The table covers main fabric for this pattern. Interfacing is separate. Matching
checks/stripes and shrinkage can require extra fabric; those extras are not
quantified by this feature. Other garments, patterned fabric, out-of-chart chest
sizes and cloth narrower than 115 cm return review guidance without a quantity.

```json
{
  "method": "lookup",
  "garment_type": "shirt",
  "height_cm": 175,
  "chest_inches": 40,
  "body_group": "average"
}
```

`height_cm` and `garment_type` are required. Chest is optional; its absence never
causes an inferred chest size. `body_group` is `average` (default) or `larger`,
selected explicitly rather than inferred from the six visual body types.
`lookup_profile` defaults to `fairfield_shirt_v1`. Supply optional
`fabric_width_cm` OR `fabric_width_inches`, never both. If width is absent,
150 cm is explicitly assumed and the response says `width_source=assumed`.
The tester labels this assumption. It must not be treated as the actual cloth width.

The largest published width no greater than actual width is selected: 140 cm
uses the 115 cm row; 44 inches is below 115 cm and receives no quantity.
There is no interpolation or width-ratio formula. Optional chest selects the
next matching published chest size upward. Height above its reference height
(or the group's highest height when chest is absent) triggers review. This
height guard is our conservative policy, not the publisher's proven fit limit.

Successful lookup returns `status=reference_only`, `estimated_fabric=null`,
and `reference_fabric` with `published_metres` and `planning_metres`. It includes
the source/chart links, selected row and explicit assumptions. For the request
above: published 2.1 m, planning 2.5 m, assumed width 150 cm, reference size M.
Planning adds 0.25 m and rounds up to 0.25 m: **our purchasing policy**, not a
publisher value or guarantee against shortage. It is a named-pattern planning
reference, not a personalised purchase quote. Validate our own garment cuts
with real cutting layouts before promoting any table to purchase advice.

Measured-only fields are rejected in lookup mode, and lookup-only fields are
rejected in measured mode. This prevents a supplied measurement being silently
ignored. Kurta lookup is deliberately not filled with guessed shirt values;
its existing measured option remains available.

## Evidence and scope (checked 2 December 2026)

Primary source: Government of Kerala, Department of Education, SCERT,
Fashion and Apparel Designing, VHSE second year (2016).

https://scert.kerala.gov.in/wp-content/uploads/2020/06/12-fashion%20and%20apparel.pdf

- Printed p88, section 3.6.3, shirt: two garment lengths plus sleeve length
  plus a four-inch allowance; 36-inch fabric basis.
- Printed p94, section 3.6.4, basic kurtha: same formula and width basis.
- Draft checks: p81 shirt front/back span; p91 kurtha hem width.
- The shirt example's operands sum to 86 inches, not its printed 84 inches.
  Exact results for the shirt/kurtha formulas are 2.1844/2.4638 m.
  The shorter printed answers (2.10/2.40) are NOT used.

This is an educational, basic-pattern estimation method, not empirical proof
for every person/design. Its exact coefficients now replace the unsupported
height/chest, belly, sleeve and garment-length ratios from the first prototype.

Cross-check: CBSE Garment Construction II, chapter 3, printed p13 (PDF p23):
https://cbseacademic.nic.in/web_material/publication/cbse/39GarmentConstruction-II-XII.pdf#page=23
It describes indicative calculations and stresses layout/design conditions.

Bharat Skills/NIMI CITS Sewing Technology, Lesson 37, printed p304 (PDF p316):
https://bharatskills.gov.in/pdf/E_Books/CITS/431/English/Sewing%20Technology%20%28Trade%20Theory%29.pdf#page=316
It identifies width, fabric design, dress pattern and body measurements as factors.

NIFT INDIAsize is body-size data, not a fabric consumption dataset. It is NOT
used by this implementation. Neither generic web calculators nor commercial
pattern-specific quantities have been treated as universal garment rules.

## API contract

POST /api/estimate-fabric/ with application/json. No AI calls, DB, uploads,
worker, token, migration or additional environment variables. Existing image,
catalog and video prompts, serializers and payloads are unchanged.

Example:

```json
{
  "height_cm": 175,
  "chest_inches": 40,
  "body_type": "regular",
  "fabric_width_inches": 44,
  "garment_type": "shirt",
  "garment_length_cm": 80,
  "sleeve_length_cm": 60,
  "fabric_pattern": "plain",
  "pre_shrunk": true
}
```

Required request fields remain height_cm (140-210), fabric_width_inches (36-60)
and garment_type. Optional measurement fields may be omitted or null:
chest_inches (28-60), garment_length_cm (20-160), sleeve_length_cm (10-100).
Bounds are product validation limits, NOT population statistics. Chest means
body circumference, not a numeric clothing label. Lengths must be measured;
height is only a sanity check, never a prediction input.

body_type defaults to regular: slim, regular, broad_shoulders, small_tummy,
heavy_tummy, heavy_build. trim/plus aliases remain isolated to this API.
broad_shoulders is an optional independent boolean. Only slim/regular without
broad shoulders currently fit the basic rule scope; other profiles get review.

Garments accepted: shirt, kurta, pant, kurti_pant. Only shirt/plain kurta have a
verified rule here. Pathani, pants, sets and custom profiles get no automatic
quantity: waist/hip/shoulder and pattern information cannot be inferred from chest.
garment_style applies to kurta only (plain default, pathani accepted for review).
sleeve is full/half for tops; the actual sleeve_length_cm is always used, never
a default inferred from the sleeve label. No sleeveless or speciality sleeves.

fabric_pattern is unspecified (default), plain or patterned. pre_shrunk defaults
to false. A numeric recommendation requires plain and explicit pre_shrunk=true:
already pre-washed/pre-shrunk as appropriate for the actual material, confirmed
by supplier/tailor. Unknown shrinkage and matching/bordered/directional fabric
require review; no guessed percentage is applied.

HTTP 200 statuses:
- estimated: estimated_fabric.recommended_metres (one purchase number),
  calculation breakdown, official source/page/formula, message and assumptions.
- needs_measurements: estimated_fabric=null, missing_fields and guidance.
- needs_fabric_details / needs_tailor_review: estimated_fabric=null and reason.

The schema no longer returns min_metres/max_metres. Consumers must handle a
null quantity; they must not keep showing an old number after a review response.
Unknown parameters, invalid units/bounds and non-finite values remain HTTP 400.
Chest stays optional at request level; absence never manufactures a chest value.

## Purchasing policy (explicitly NOT official tailoring data)

All eligible calculations retain the narrower 36-inch source basis. Wider
fabric never receives an unverified length discount. Draft-width checks are
necessary guards, not a complete pattern/marker validation.

Compute source formula with exact 2.54 cm/inch conversion using Decimal. Add
0.25 m extra purchase stock, then round UP to the next 0.25 m. These two
quarter-metre settings are an adjustable product policy chosen for the owner's
preference for excess rather than shortage, not scientific measurements.

Do not describe the result as guaranteed, calibrated to local cutting records,
or scientifically accurate for all bodies. Basic-pattern validity, actual usable
fabric width, measurement errors, cutting choices and material condition still
matter. Confirm the actual layout before purchase. No lining/dupatta or special
trims/design changes are included. Unsupported cases deliberately produce no
quantity rather than a low or fabricated recommendation.

## Tester and verification

For kurta, the tester shows a separate measurement guide with SCERT's sample
measurements (printed p90) and formula reference (p94). Example values are
display-only: switching garments never fills them into customer fields. The
example uses chest 36 inches, full length 35 inches and sleeve 23 inches;
it is a basic straight kurtha, not a universal size or Pathani rule.
Missing kurta measurements and unsupported cuts return garment-specific guidance.

Only the local testing panel is updated. It has optional measured lengths,
plain/patterned fabric selection, pre-shrunk confirmation, a source link and an
upward-rounded recommended number. No predicted chest or low range is displayed.
Desktop copies are updated with tools/install_tester_ui.py, preserving backups.

Tests pin both published examples with exact unit conversion, upward rounding,
no width discount, absent/null measurements, unsafe/unknown fabric, unsupported
body/cut cases and request isolation. They verify implementation of the cited
rules, not real-world shortage probability. Local tailor validation remains
necessary before claiming customer-specific accuracy or a zero-shortage rate.
