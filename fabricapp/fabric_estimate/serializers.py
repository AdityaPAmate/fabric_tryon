import math
from collections.abc import Mapping

from rest_framework import serializers

from .profiles import (
    BODY_ALIASES, BODY_PROFILES, SUPPORTED_GARMENTS, SUPPORTED_KURTA_STYLES,
)
from .lookup_profiles import LOOKUP_PROFILES


class FiniteFloatField(serializers.FloatField):
    """Reject booleans and NaN/Infinity, including string variants."""

    def to_internal_value(self, data):
        if isinstance(data, bool):
            self.fail("invalid")
        value = super().to_internal_value(data)
        if not math.isfinite(value):
            self.fail("invalid")
        return value


class FabricEstimateSerializer(serializers.Serializer):
    # Preserve existing callers; the tester explicitly selects the new lookup mode.
    method = serializers.ChoiceField(choices=("measured", "lookup"), default="measured")
    lookup_profile = serializers.ChoiceField(choices=tuple(LOOKUP_PROFILES), required=False)
    body_group = serializers.ChoiceField(choices=("average", "larger"), required=False)
    height_cm = FiniteFloatField(min_value=140, max_value=210)
    chest_inches = FiniteFloatField(
        required=False, allow_null=True, min_value=28, max_value=60,
    )
    fabric_width_inches = FiniteFloatField(required=False, allow_null=True, min_value=36, max_value=60)
    fabric_width_cm = FiniteFloatField(required=False, allow_null=True, min_value=90, max_value=160)
    body_type = serializers.ChoiceField(
        choices=BODY_PROFILES + tuple(BODY_ALIASES), default="regular",
    )
    broad_shoulders = serializers.BooleanField(default=False)
    garment_type = serializers.ChoiceField(choices=SUPPORTED_GARMENTS)
    garment_style = serializers.ChoiceField(
        choices=SUPPORTED_KURTA_STYLES, required=False,
    )
    sleeve = serializers.ChoiceField(choices=("full", "half"), required=False)
    garment_length_cm = FiniteFloatField(required=False, allow_null=True, min_value=20, max_value=160)
    sleeve_length_cm = FiniteFloatField(required=False, allow_null=True, min_value=10, max_value=100)
    fabric_pattern = serializers.ChoiceField(
        choices=("unspecified", "plain", "patterned"), default="unspecified",
    )
    pre_shrunk = serializers.BooleanField(default=False)

    def to_internal_value(self, data):
        if not isinstance(data, Mapping):
            return super().to_internal_value(data)
        unknown = set(data) - set(self.fields)
        if unknown:
            raise serializers.ValidationError({
                key: ["Unknown parameter."] for key in sorted(unknown)
            })
        return super().to_internal_value(data)

    def validate(self, data):
        if data["method"] == "lookup":
            unsupported = set(self.initial_data) & {
                "body_type", "broad_shoulders", "garment_style", "sleeve",
                "garment_length_cm", "sleeve_length_cm",
            }
            if unsupported:
                raise serializers.ValidationError({key: "Not used in lookup mode. Use body_group and a named lookup_profile."
                                                   for key in sorted(unsupported)})
            if data.get("fabric_width_cm") is not None and data.get("fabric_width_inches") is not None:
                raise serializers.ValidationError({"fabric_width_cm": "Supply width in cm OR inches, not both."})
            data.setdefault("lookup_profile", "fairfield_shirt_v1")
            data.setdefault("body_group", "average")
            return data
        lookup_only = set(self.initial_data) & {"lookup_profile", "body_group", "fabric_width_cm"}
        if lookup_only:
            raise serializers.ValidationError({key: "Only used with method=lookup." for key in sorted(lookup_only)})
        if data.get("fabric_width_inches") is None:
            raise serializers.ValidationError({"fabric_width_inches": "Required for measured mode."})
        garment = data["garment_type"]
        if garment != "kurta" and "garment_style" in data:
            raise serializers.ValidationError({
                "garment_style": "Only used for kurta; omit it for other garments.",
            })
        if garment == "pant" and "sleeve" in data:
            raise serializers.ValidationError({"sleeve": "Not used for pant."})
        if garment == "kurta":
            data.setdefault("garment_style", "plain")
        if garment != "pant":
            data.setdefault("sleeve", "full")
        if data.get("garment_length_cm") is not None and data["garment_length_cm"] >= data["height_cm"]:
            raise serializers.ValidationError({"garment_length_cm": "Check units: garment length must be below body height."})
        data["body_type"] = BODY_ALIASES.get(data["body_type"], data["body_type"])
        return data
