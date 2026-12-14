from django.db import transaction
from django.db.models import (
    Avg, BooleanField, Count, Exists, FloatField, IntegerField, Max,
    OuterRef, Prefetch, Subquery, Value,
)
from django.db.models.deletion import ProtectedError
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import filters, generics, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from app.interactions.models import Comment, Favorite, Rating
from app.recipes.filters import RecipeFilter, RecipeOrderingFilter
from app.recipes.models import (
    Category,
    Ingredient,
    Recipe,
    RecipeImage,
    RecipeIngredient,
    Tag,
)
from app.recipes.permissions import IsStaffOrReadOnly
from app.recipes.serializers import (
    CategorySerializer,
    IngredientSerializer,
    RecipeDetailSerializer,
    RecipeImageUploadSerializer,
    RecipeListSerializer,
    RecipeWriteSerializer,
    TagSerializer,
)


def _count_sub(model):
    return Coalesce(
        Subquery(
            model.objects.filter(recipe=OuterRef("pk"))
            .order_by()
            .values("recipe")
            .annotate(c=Count("pk"))
            .values("c")[:1],
            output_field=IntegerField(),
        ),
        0,
    )


def _avg_rating_sub():
    return Subquery(
        Rating.objects.filter(recipe=OuterRef("pk"))
        .order_by()
        .values("recipe")
        .annotate(a=Avg("value"))
        .values("a")[:1],
        output_field=FloatField(),
    )


MAX_IMAGES_PER_RECIPE = 10


class RecipeImageCreateView(generics.CreateAPIView):
    """Загрузка фото (multipart/form-data, поле image). Только персонал."""

    serializer_class = RecipeImageUploadSerializer
    permission_classes = [IsStaffOrReadOnly]
    parser_classes = [MultiPartParser, FormParser]

    @transaction.atomic
    def perform_create(self, serializer):
        # блокируем строку рецепта, чтобы два параллельных запроса
        # не обошли лимит в 10 фото
        recipe = get_object_or_404(
            Recipe.objects.select_for_update(), pk=self.kwargs["recipe_id"]
        )
        images = recipe.recipe_images
        if images.count() >= MAX_IMAGES_PER_RECIPE:
            raise ValidationError(
                {"image": f"Не больше {MAX_IMAGES_PER_RECIPE} фото на рецепт."}
            )
        last = images.aggregate(m=Max("position"))["m"]
        serializer.save(
            recipe=recipe, position=0 if last is None else last + 1
        )


class RecipeImageDestroyView(generics.DestroyAPIView):
    permission_classes = [IsStaffOrReadOnly]
    serializer_class = RecipeImageUploadSerializer
    lookup_url_kwarg = "image_id"

    def get_queryset(self):
        # .get(): при генерации схемы Swagger kwargs пустые
        return RecipeImage.objects.filter(
            recipe_id=self.kwargs.get("recipe_id")
        )


class ProtectedDeleteMixin:
    """PROTECT в моделях при удалении даёт ProtectedError, а это 500.
    Превращаем его в понятный 409."""

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {"detail": "Нельзя удалить: объект используется в рецептах."},
                status=status.HTTP_409_CONFLICT,
            )


class CategoryViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsStaffOrReadOnly]


class TagViewSet(viewsets.ModelViewSet):
    queryset = Tag.objects.all()
    serializer_class = TagSerializer
    permission_classes = [IsStaffOrReadOnly]


class IngredientViewSet(ProtectedDeleteMixin, viewsets.ModelViewSet):
    queryset = Ingredient.objects.all()
    serializer_class = IngredientSerializer
    permission_classes = [IsStaffOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ["name"]


@extend_schema_view(
    create=extend_schema(responses={201: RecipeDetailSerializer}),
    update=extend_schema(responses={200: RecipeDetailSerializer}),
    partial_update=extend_schema(
        description=(
            "Частичное обновление. Если переданы ingredients или steps, "
            "они заменяются целиком; если не переданы, остаются прежними."
        ),
        responses={200: RecipeDetailSerializer},
    ),
)
class RecipeViewSet(viewsets.ModelViewSet):
    permission_classes = [IsStaffOrReadOnly]
    filter_backends = [
        DjangoFilterBackend,
        filters.SearchFilter,
        RecipeOrderingFilter,
    ]
    filterset_class = RecipeFilter
    search_fields = ["title"]
    ordering_fields = [
        "created_at", "cooking_time", "avg_rating", "favorites_count",
    ]

    def get_serializer_class(self):
        if self.action == "list":
            return RecipeListSerializer
        if self.action in ("create", "update", "partial_update"):
            return RecipeWriteSerializer
        return RecipeDetailSerializer

    def get_queryset(self):
        user = self.request.user
        authenticated = user.is_authenticated

        qs = Recipe.objects.select_related("category").annotate(
            avg_rating=_avg_rating_sub(),
            ratings_count=_count_sub(Rating),
            favorites_count=_count_sub(Favorite),
        )

        if authenticated:
            qs = qs.annotate(
                is_favorited=Exists(
                    Favorite.objects.filter(user=user, recipe=OuterRef("pk"))
                )
            )
        else:
            qs = qs.annotate(
                is_favorited=Value(False, output_field=BooleanField())
            )

        if self.action == "list":
            return qs.prefetch_related("recipe_images")

        # деталь, а также get_object() внутри update и destroy
        if authenticated:
            my_rating = Subquery(
                Rating.objects.filter(user=user, recipe=OuterRef("pk"))
                .values("value")[:1]
            )
        else:
            my_rating = Value(None, output_field=IntegerField())

        return (
            qs.select_related("author")
            .annotate(
                comments_count=_count_sub(Comment),
                my_rating=my_rating,
            )
            .prefetch_related(
                "tags",
                "recipe_images",
                "steps",
                Prefetch(
                    "ingredients",
                    queryset=RecipeIngredient.objects.select_related(
                        "ingredient"
                    ),
                ),
            )
        )

    def _detail_response(self, pk, status_code):
        """Перечитываем рецепт с аннотациями и отдаём как в retrieve."""
        recipe = self.get_queryset().get(pk=pk)
        data = RecipeDetailSerializer(
            recipe, context=self.get_serializer_context()
        ).data
        return Response(data, status=status_code)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        recipe = serializer.save()
        return self._detail_response(recipe.pk, status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(
            instance, data=request.data, partial=partial
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return self._detail_response(instance.pk, status.HTTP_200_OK)