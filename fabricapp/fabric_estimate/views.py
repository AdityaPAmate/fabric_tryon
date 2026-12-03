from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import FabricEstimateSerializer
from .service import estimate_fabric
from .lookup import lookup_fabric


class FabricEstimateView(APIView):
    """Independent calculation only; no uploads, job IDs or AI calls."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = FabricEstimateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({"message": "Check the supplied values.", "errors": serializer.errors}, status=400)
        try:
            data = serializer.validated_data
            result = lookup_fabric(data) if data["method"] == "lookup" else estimate_fabric(data)
        except ValueError as exc:
            return Response({"message": str(exc)}, status=400)
        return Response(result)
