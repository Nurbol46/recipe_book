from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.permissions import (
    IsAuthenticated,
    IsAuthenticatedOrReadOnly,
)
from rest_framework.response import Response
from rest_framework.views import APIView
from drf_spectacular.utils import extend_schema

from app.interactions.models import Comment, Favorite, Rating
from app.interactions.permissions import IsCommentAuthorOrStaffForDelete
from app.interactions.serializers import (
    CommentSerializer,
    RatingSerializer,
)
from app.recipes.models import Recipe


@extend_schema(request=None, responses={200: None, 201: None, 204: None})
class FavoriteView(APIView):
    """POST — добавить рецепт в избранное, DELETE — убрать."""

    permission_classes = [IsAuthenticated]

    def post(self, request, recipe_id):
        recipe = get_object_or_404(Recipe, pk=recipe_id)
        _, created = Favorite.objects.get_or_create(
            user=request.user, recipe=recipe
        )
        return Response(
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )

    def delete(self, request, recipe_id):
        recipe = get_object_or_404(Recipe, pk=recipe_id)
        Favorite.objects.filter(user=request.user, recipe=recipe).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class RatingView(generics.GenericAPIView):
    """PUT — поставить или обновить оценку, DELETE — убрать."""

    serializer_class = RatingSerializer
    permission_classes = [IsAuthenticated]

    def put(self, request, recipe_id):
        recipe = get_object_or_404(Recipe, pk=recipe_id)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        rating, _ = Rating.objects.update_or_create(
            user=request.user,
            recipe=recipe,
            defaults={"value": serializer.validated_data["value"]},
        )
        return Response(self.get_serializer(rating).data)

    def delete(self, request, recipe_id):
        recipe = get_object_or_404(Recipe, pk=recipe_id)
        Rating.objects.filter(user=request.user, recipe=recipe).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class RecipeCommentListCreateView(generics.ListCreateAPIView):
    """GET — комментарии рецепта (всем), POST — добавить (авторизованным)."""

    serializer_class = CommentSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]

    def get_recipe(self):
        return get_object_or_404(Recipe, pk=self.kwargs["recipe_id"])

    def get_queryset(self):
        # drf-spectacular вызывает get_queryset без kwargs
        if getattr(self, "swagger_fake_view", False):
            return Comment.objects.none()
        return self.get_recipe().comments.select_related("user")

    def perform_create(self, serializer):
        serializer.save(user=self.request.user, recipe=self.get_recipe())


class CommentDetailView(generics.RetrieveUpdateDestroyAPIView):
    """PATCH — только автор, DELETE — автор или персонал."""

    queryset = Comment.objects.select_related("user")
    serializer_class = CommentSerializer
    permission_classes = [IsAuthenticated, IsCommentAuthorOrStaffForDelete]
    http_method_names = ["patch", "delete", "options"]