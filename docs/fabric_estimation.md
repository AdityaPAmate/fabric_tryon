# Fabric estimator: shirt & pant layout calculators & kurta SCERT rules

This independent endpoint (`POST /api/estimate-fabric/`) does not call or modify
image, catalog or video generation. Existing prompts, serializers and payloads
for try-on, catalog and video are unchanged.

## Shirt fabric calculation (`garment_type: "shirt"`)

Implemented in `fabricapp/fabric_estimate/shirt.py` via `calculate_shirt_fabric`.
Covers a regular-fit full-sleeve shirt across plain, printed, striped and check
fabrics using a 2D Best-Fit bin-packing layout with larger-area splitting.

All inputs are in cm (with `safety_buffer` as a decimal fraction):

```json
{
  "garment_type": "shirt",
  "chest": 100,
  "stomach": 95,
  "shirt_len": 74,
  "sleeve_len": 62,
  "shoulder": 46,
  "fabric_width": 150,
  "safety_buffer": 0.05
}
```

- Required: `chest`, `stomach`, `shirt_len`, `sleeve_len`, `shoulder`.
- Optional: `fabric_width` (default `150` cm; usable width is `fabric_width - 4` cm),
  `safety_buffer` (default `0.05`, i.e., 5%).
- Returns `fabric_width_cm`, `raw_length_cm`, `final_length_meters`,
  `safety_buffer`, and `placed_parts` (`name`, `x`, `y`, `w`, `l`).
- Returns HTTP 400 if any pattern piece exceeds `cuttable_width = fabric_width - 4`.

## Pant fabric calculation (`garment_type: "pant"`)

Implemented in `fabricapp/fabric_estimate/pant.py` via `calculate_pant_fabric`.
Covers a regular-fit formal trouser across double panha (`150 cm`), single panha
(`90 cm`), or any other width using the same 2D Best-Fit bin-packing layout.

All inputs are in cm (with `safety_buffer` as a decimal fraction):

```json
{
  "garment_type": "pant",
  "waist": 86,
  "hip": 102,
  "pant_len": 102,
  "fabric_width": 150,
  "safety_buffer": 0.05
}
```

- Required: `waist`, `hip`, `pant_len`.
- Optional: `fabric_width` (default `150` cm; usable width is `fabric_width - 4` cm),
  `safety_buffer` (default `0.05`, i.e., 5%).
- Returns `fabric_width_cm`, `raw_length_cm`, `final_length_meters`,
  `safety_buffer`, and `placed_parts` (`name`, `x`, `y`, `w`, `l`).
- Returns HTTP 400 if any pattern piece exceeds `cuttable_width = fabric_width - 4`.

## Kurta / Kurti+Pant (`garment_type != "shirt"` and `!= "pant"`)

Retains the existing SCERT Kerala basic straight kurta calculation (`service.py`):

- Primary source: Government of Kerala, Department of Education, SCERT,
  Fashion and Apparel Designing, VHSE second year (2016), printed p94,
  section 3.6.4 (`2 x garment length + sleeve length + 4 inches`, 36-inch width basis).
- Required fields: `height_cm` (140–210), `fabric_width_inches` (36–60), `garment_type`
  (`kurta`, `kurti_pant`).
- Optional fields: `chest_inches`, `garment_length_cm`, `sleeve_length_cm`,
  `garment_style` (`plain`/`pathani` for kurta), `sleeve`, `body_type`,
  `broad_shoulders`, `fabric_pattern`, `pre_shrunk`.
- Pathani kurta, `kurti_pant`, non-plain/unshrunk cloth and non-basic body
  profiles return `needs_tailor_review` or `needs_measurements` without guessing.
