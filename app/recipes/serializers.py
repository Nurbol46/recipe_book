from decimal import Decimal

from django.db import transaction
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from app.recipes.models import (
    Category,
    Ingredient,
    Recipe,
    RecipeImage,
    RecipeIngredient,
    RecipeStep,
    Tag,
)


# ---------- Справочники ----------

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ("id", "name", "slug")


class TagSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tag
        fields = ("id", "name", "slug")


class IngredientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Ingredient
        fields = ("id", "name")

    def validate_name(self, value):
        # В модели уникальность через Lower(), поэтому DRF сам её не проверит
        value = value.strip()
        qs = Ingredient.objects.filter(name__iexact=value)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(
                "Ингредиент с таким названием уже существует."
            )
        return value


# ---------- Вложенные объекты (чтение) ----------

class RecipeAuthorSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    username = serializers.CharField(read_only=True)


class RecipeImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = RecipeImage
        fields = ("id", "image", "position")
        read_only_fields = fields


class RecipeStepSerializer(serializers.ModelSerializer):
    """Используется и для чтения, и для записи шагов."""

    class Meta:
        model = RecipeStep
        fields = ("order", "text")


class RecipeIngredientReadSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source="ingredient_id", read_only=True)
    name = serializers.CharField(source="ingredient.name", read_only=True)

    class Meta:
        model = RecipeIngredient
        fields = ("id", "name", "amount", "unit")


# ---------- Чтение рецептов ----------

class RecipeListSerializer(serializers.ModelSerializer):
    category = CategorySerializer(read_only=True)
    main_image = serializers.SerializerMethodField()

    # Поля ниже приходят из annotate() во view
    avg_rating = serializers.DecimalField(
        max_digits=3, decimal_places=1, coerce_to_string=False,
        read_only=True, allow_null=True,
    )
    ratings_count = serializers.IntegerField(read_only=True)
    favorites_count = serializers.IntegerField(read_only=True)
    is_favorited = serializers.BooleanField(read_only=True)

    class Meta:
        model = Recipe
        fields = (
            "id", "title", "main_image", "category", "cooking_time",
            "servings", "avg_rating", "ratings_count", "favorites_count",
            "is_favorited",
        )

    @extend_schema_field(serializers.URLField(allow_null=True))
    def get_main_image(self, obj):
        # recipe_images идут из prefetch, сортировка по position
        # согласно Meta.ordering.
        images = list(obj.recipe_images.all())
        if not images:
            return None
        url = images[0].image.url
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url


class RecipeDetailSerializer(RecipeListSerializer):
    tags = TagSerializer(many=True, read_only=True)
    ingredients = RecipeIngredientReadSerializer(many=True, read_only=True)
    steps = RecipeStepSerializer(many=True, read_only=True)
    images = RecipeImageSerializer(
        source="recipe_images", many=True, read_only=True
    )
    author = RecipeAuthorSerializer(read_only=True)
    my_rating = serializers.IntegerField(read_only=True, allow_null=True)
    comments_count = serializers.IntegerField(read_only=True)

    class Meta(RecipeListSerializer.Meta):
        fields = RecipeListSerializer.Meta.fields + (
            "description", "tags", "ingredients", "steps", "images",
            "my_rating", "comments_count", "author", "created_at",
        )


# ---------- Запись рецептов ----------

class RecipeIngredientWriteSerializer(serializers.Serializer):
    id = serializers.PrimaryKeyRelatedField(
        queryset=Ingredient.objects.all(), source="ingredient"
    )
    amount = serializers.DecimalField(
        max_digits=8, decimal_places=2, min_value=Decimal("0.01")
    )
    unit = serializers.ChoiceField(choices=RecipeIngredient.UNIT_CHOICES)


class RecipeWriteSerializer(serializers.ModelSerializer):
    category = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all()
    )
    tags = serializers.PrimaryKeyRelatedField(
        queryset=Tag.objects.all(), many=True, required=False
    )
    ingredients = RecipeIngredientWriteSerializer(many=True, allow_empty=False)
    steps = RecipeStepSerializer(many=True, allow_empty=False)

    class Meta:
        model = Recipe
        fields = (
            "id", "title", "description", "category", "tags",
            "cooking_time", "servings", "ingredients", "steps",
        )

    def validate_ingredients(self, value):
        # При PATCH вложенные сериализаторы считаются partial,
        # поэтому обязательные ключи проверяем вручную
        for item in value:
            if not {"ingredient", "amount", "unit"} <= item.keys():
                raise serializers.ValidationError(
                    "У каждого ингредиента нужны id, amount и unit."
                )
        ids = [item["ingredient"].id for item in value]
        if len(ids) != len(set(ids)):
            raise serializers.ValidationError(
                "Ингредиенты не должны повторяться."
            )
        return value

    def validate_steps(self, value):
        for item in value:
            if not {"order", "text"} <= item.keys():
                raise serializers.ValidationError(
                    "У каждого шага нужны order и text."
                )
        orders = [item["order"] for item in value]
        if len(orders) != len(set(orders)):
            raise serializers.ValidationError(
                "Номера шагов не должны повторяться."
            )
        return value

    def _replace_nested(self, recipe, ingredients, steps):
        if ingredients is not None:
            recipe.ingredients.all().delete()
            RecipeIngredient.objects.bulk_create(
                [
                    RecipeIngredient(recipe=recipe, **item)
                    for item in ingredients
                ]
            )
        if steps is not None:
            recipe.steps.all().delete()
            RecipeStep.objects.bulk_create(
                [RecipeStep(recipe=recipe, **item) for item in steps]
            )

    @transaction.atomic
    def create(self, validated_data):
        ingredients = validated_data.pop("ingredients")
        steps = validated_data.pop("steps")
        validated_data["author"] = self.context["request"].user
        recipe = super().create(validated_data)  # теги выставит сам DRF
        self._replace_nested(recipe, ingredients, steps)
        return recipe

    @transaction.atomic
    def update(self, instance, validated_data):
        ingredients = validated_data.pop("ingredients", None)
        steps = validated_data.pop("steps", None)
        instance = super().update(instance, validated_data)
        self._replace_nested(instance, ingredients, steps)
        return instance


class RecipeImageUploadSerializer(serializers.ModelSerializer):
    MAX_SIZE = 5 * 1024 * 1024
    ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}

    class Meta:
        model = RecipeImage
        fields = ("id", "image", "position")
        read_only_fields = ("id", "position")

    def validate_image(self, value):
        if value.size > self.MAX_SIZE:
            raise serializers.ValidationError("Файл больше 5 МБ.")
        # content_type определяет Pillow по содержимому, а не клиент
        if getattr(value, "content_type", None) not in self.ALLOWED_TYPES:
            raise serializers.ValidationError(
                "Допустимы только JPEG, PNG и WebP."
            )
        return value