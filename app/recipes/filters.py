from django.db.models import Exists, F, OuterRef
from django_filters import rest_framework as df
from rest_framework import filters
from rest_framework.exceptions import ValidationError

from app.recipes.models import Recipe, RecipeIngredient

MAX_IDS = 20


class NumberInFilter(df.BaseInFilter, df.NumberFilter):
    """Список чисел через запятую: ?tags=1,2,3"""


class RecipeFilter(df.FilterSet):
    category = df.NumberFilter(
        field_name="category_id",
        help_text="id категории",
    )
    tags = NumberInFilter(
        method="filter_tags",
        help_text="id тегов через запятую. Рецепты хотя бы с одним из них.",
    )
    ingredients = NumberInFilter(
        method="filter_ingredients",
        help_text=(
            "id ингредиентов через запятую. По умолчанию рецепт должен "
            "содержать все указанные (см. ingredients_mode)."
        ),
    )
    ingredients_mode = df.ChoiceFilter(
        choices=[("all", "все указанные"), ("any", "хотя бы один")],
        method="filter_noop",
        help_text="all (по умолчанию) или any. Работает вместе с ingredients.",
    )
    time_min = df.NumberFilter(
        field_name="cooking_time",
        lookup_expr="gte",
        help_text="Время приготовления от, минут",
    )
    time_max = df.NumberFilter(
        field_name="cooking_time",
        lookup_expr="lte",
        help_text="Время приготовления до, минут",
    )
    is_favorited = df.BooleanFilter(
        method="filter_is_favorited",
        help_text=(
            "true: только избранное текущего пользователя "
            "(для анонима пустой список). false игнорируется."
        ),
    )

    class Meta:
        model = Recipe
        fields = []

    @staticmethod
    def _ids(value):
        ids = {int(v) for v in value}
        if len(ids) > MAX_IDS:
            raise ValidationError(f"Не больше {MAX_IDS} значений.")
        return ids

    def filter_noop(self, queryset, name, value):
        # ingredients_mode читается внутри filter_ingredients
        return queryset

    def filter_tags(self, queryset, name, value):
        if not value:
            return queryset
        through = Recipe.tags.through
        return queryset.filter(
            Exists(
                through.objects.filter(
                    recipe_id=OuterRef("pk"), tag_id__in=self._ids(value)
                )
            )
        )

    def filter_ingredients(self, queryset, name, value):
        if not value:
            return queryset
        ids = self._ids(value)
        mode = self.form.cleaned_data.get("ingredients_mode") or "all"

        if mode == "any":
            return queryset.filter(
                Exists(
                    RecipeIngredient.objects.filter(
                        recipe=OuterRef("pk"), ingredient_id__in=ids
                    )
                )
            )
        # all: отдельное условие EXISTS на каждый id
        for ingredient_id in ids:
            queryset = queryset.filter(
                Exists(
                    RecipeIngredient.objects.filter(
                        recipe=OuterRef("pk"), ingredient_id=ingredient_id
                    )
                )
            )
        return queryset

    def filter_is_favorited(self, queryset, name, value):
        if value is not True:
            return queryset
        if not self.request.user.is_authenticated:
            return queryset.none()
        return queryset.filter(is_favorited=True)


class RecipeOrderingFilter(filters.OrderingFilter):
    """Сортировка с двумя поправками к стандартной:
    1) NULL всегда в конце (в PostgreSQL при DESC они шли бы первыми,
       и рецепты без оценок оказались бы «лучшими»);
    2) запасной ключ -id, иначе при одинаковых значениях страницы
       пагинации могут дублировать или терять записи."""

    def filter_queryset(self, request, queryset, view):
        ordering = self.get_ordering(request, queryset, view)
        if not ordering:
            return queryset
        expressions = []
        for field in ordering:
            expr = F(field.lstrip("-"))
            expressions.append(
                expr.desc(nulls_last=True)
                if field.startswith("-")
                else expr.asc(nulls_last=True)
            )
        expressions.append(F("id").desc())
        return queryset.order_by(*expressions)