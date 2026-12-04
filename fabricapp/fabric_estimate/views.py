from collections.abc import Mapping

from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import FabricEstimateSerializer, ShirtFabricEstimateSerializer
from .service import estimate_fabric
from .shirt import estimate_shirt_fabric


class FabricEstimateView(APIView):
    """Independent calculation only; no uploads, job IDs or AI calls."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        is_shirt = isinstance(request.data, Mapping) and request.data.get("garment_type") == "shirt"
        serializer_cls = ShirtFabricEstimateSerializer if is_shirt else FabricEstimateSerializer
        serializer = serializer_cls(data=request.data)
        if not serializer.is_valid():
            return Response({"message": "Check the supplied values.", "errors": serializer.errors}, status=400)
        try:
            data = serializer.validated_data
            result = estimate_shirt_fabric(data) if is_shirt else estimate_fabric(data)
        except ValueError as exc:
            return Response({"message": str(exc)}, status=400)
        return Response(result)
