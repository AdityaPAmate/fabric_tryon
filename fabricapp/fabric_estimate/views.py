from collections.abc import Mapping

from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .pant import estimate_pant_fabric
from .serializers import (
    FabricEstimateSerializer, PantFabricEstimateSerializer, ShirtFabricEstimateSerializer,
)
from .service import estimate_fabric
from .shirt import estimate_shirt_fabric

LAYOUT_ESTIMATORS = {
    "shirt": (ShirtFabricEstimateSerializer, estimate_shirt_fabric),
    "pant": (PantFabricEstimateSerializer, estimate_pant_fabric),
}


class FabricEstimateView(APIView):
    """Independent calculation only; no uploads, job IDs or AI calls."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        garment_type = request.data.get("garment_type") if isinstance(request.data, Mapping) else None
        serializer_cls, estimator_fn = LAYOUT_ESTIMATORS.get(
            garment_type, (FabricEstimateSerializer, estimate_fabric),
        )
        serializer = serializer_cls(data=request.data)
        if not serializer.is_valid():
            return Response({"message": "Check the supplied values.", "errors": serializer.errors}, status=400)
        try:
            result = estimator_fn(serializer.validated_data)
        except ValueError as exc:
            return Response({"message": str(exc)}, status=400)
        return Response(result)
