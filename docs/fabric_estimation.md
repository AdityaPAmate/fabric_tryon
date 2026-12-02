# Fabric quantity estimator — provisional, independent API

`POST /api/estimate-fabric/` performs a synchronous, local calculation. It does
not generate images, call an AI provider, upload files, create jobs, or query
the database. It neither calls nor changes the image/catalog/video serializers,
garment builders or prompts. No new environment variables or migrations.

## Request

Content-Type: `application/json`. Values are measurements, not label sizes.

```json
{
  "height_cm": 175,
  "chest_inches": 40,
  "body_type": "regular",
  "fabric_width_inches": 44,
  "garment_type": "shirt",
  "sleeve": "full"
}
```

- Required: `height_cm` (140–210), `fabric_width_inches` (36–60), `garment_type`.
- Optional: `chest_inches` (28–60); omit or pass null if unknown. No empty string.
- `body_type`: `slim`, `regular` (default), `broad_shoulders`, `small_tummy`,
  `heavy_tummy`, `heavy_build`. `trim`/`plus` are compatibility aliases for
  regular/heavy_build, confined to this estimator.
- `broad_shoulders`: optional boolean, default false; can combine with tummy.
- Garments: `shirt`, `kurta`, `pant`, `kurti_pant` (straight cuts).
- `garment_style`: kurta only, `plain` (default) or `pathani`.
- `sleeve`: tops only, `full` (default) or `half`.
- Unknown fields, booleans as measurements and non-finite numbers are rejected.
- Children, saree, blazer, sherwani/jodhpuri, flared/bordered garments, and sizes
  outside these ranges are not covered. Do not substitute another garment rule.

HTTP 200 returns `estimated_fabric.min_metres/max_metres`, width, garment,
`estimate_type: "rough"`, `chest_source: "provided" | "estimated"`, component
quantities, a purchase caution and assumptions. No job ID/token/polling.
HTTP 400 returns a readable `message` and field `errors` where applicable.

## What the calculation does — and does NOT prove

The initial implementation is **a provisional geometric heuristic**, not an
INDIAsize-derived algorithm or a tailor-validated consumption table. It is
available for testing; no accuracy percentage, fit or purchase guarantee.

Editable assumptions are in `fabricapp/fabric_estimate/profiles.py`; computation
is in `service.py`. The current proportion constants and margins are engineering
starting assumptions, not published tailoring standards. Replace/calibrate them
with cutting records before relying on results for customer purchases.

1. Convert supplied chest and fabric width from inches to cm (2.54 exactly).
2. If chest is absent, use height × the selected profile's provisional chest
   ratio. Profile belly ratios provide a conservative torso envelope; shoulders
   add room independently. No image/face/body detection occurs.
3. Estimate two torso and two sleeve bounding rectangles for tops, or four
   trouser envelopes. Height ratios approximate garment lengths. Body panels
   have seam/hem room; collars/cuffs or waistbands have a separate reserve.
4. Subtract 4 cm total selvedge allowance from supplied width. For each group,
   fit whole rectangles across usable width and count rows. Never infer length
   by simply multiplying by inverse fabric width. This does NOT solve an actual
   cutting marker: nesting could reduce use and design details could increase it.
5. Compute low/high layouts using ±2 cm chest when measured or ±10 cm when
   inferred, then add a 15 cm / 45 cm high-end planning reserve respectively.
   These margins are not statistical confidence bounds. Round each component
   upward to 0.25 m and sum for sets, assuming the same fabric width.
6. If a piece cannot fit across the width, return an error requiring wider
   fabric/tailor review rather than inventing a result.

Waist/hip are unmeasured for pants. Set quantities exclude dupatta. All results
exclude shrinkage, lining, directional prints, checks/stripe matching and
embroidery placement. The result explains these exclusions. Do not treat the
generated person's visual `body_type` as the customer's actual measurements.

## Research references (not calibration data for these coefficients)

- [Tilly and the Buttons](https://tillyandthebuttons.com/blogs/sewing/a-look-inside-our-sewing-patterns): size, design variation and width determine yardage.
- [Merchant & Mills, The All State](https://merchantandmills.com/products/the-all-state): specific short-sleeve shirt chart; not a universal shirt rule.
- [NIFT INDIAsize](https://nift.ac.in/indiasize/): Indian body-size charts; not fabric consumption records.
- [Simplicity](https://simplicity.com/blog/how-to-sew-striped-fabric): matching/directional layouts can require extra cloth.

Before customer rollout: collect relevant tailor cutting records; calibrate per
garment/cut/width/size; validate on separate records; measure underestimation,
overbuying and range coverage. Add unsupported garment profiles only with data.

## Tester and checks

The local `tools/tester_ui/index.html` has a separate calculator form and scoped
JS/CSS, using the existing backend URL field. Its body types/measurements never
enter generation FormData. The tester is NOT a final website design. Desktop
copies require `python tools/install_tester_ui.py`; outputs/reports are preserved.

```text
python manage.py test fabricapp.test_fabric_estimate
node --test tools/tester_ui/tests/fabric_estimate.test.cjs
```

Tests establish contract, conversions, deterministic behavior, missing-chest
handling, width effects and route isolation, not real tailoring accuracy.
