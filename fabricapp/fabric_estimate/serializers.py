import math
from collections.abc import Mapping

from rest_framework import serializers

from .profiles import (
    BODY_ALIASES, BODY_PROFILES, SUPPORTED_GARMENTS, SUPPORTED_KURTA_STYLES,
)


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
    height_cm = FiniteFloatField(min_value=140, max_value=210)
    chest_inches = FiniteFloatField(
        required=False, allow_null=True, min_value=28, max_value=60,
    )
    fabric_width_inches = FiniteFloatField(min_value=36, max_value=60)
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
