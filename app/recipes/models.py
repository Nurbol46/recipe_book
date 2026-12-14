import uuid
from pathlib import Path
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models
from django.db.models.functions import Lower


def recipe_image_path(instance, filename):
    """Имя файла на диске — uuid, оригинальное имя не используем."""
    ext = Path(filename).suffix.lower()
    return f"recipe_images/{uuid.uuid4().hex}{ext}"


class Category(models.Model):
    name = models.CharField("Название", max_length=100, unique=True)
    slug = models.SlugField("Slug", max_length=100, unique=True)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name = "Категория"
        verbose_name_plural = "Категории"
        ordering = ["name"]


class Tag(models.Model):
    name = models.CharField("Название", max_length=100, unique=True)
    slug = models.SlugField("Slug", max_length=100, unique=True)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name = "Тег"
        verbose_name_plural = "Теги"
        ordering = ["name"]


class Ingredient(models.Model):
    name = models.CharField("Название", max_length=100)

    def __str__(self):
        return self.name

    class Meta:
        verbose_name = "Ингредиент"
        verbose_name_plural = "Ингредиенты"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                name="unique_ingredient_name_ci",
            )
        ]


class Recipe(models.Model):
    author = models.ForeignKey(
        "users.User",
        on_delete=models.SET_NULL,
        null=True,
        related_name="recipes",
        verbose_name="Автор",
    )
    title = models.CharField("Название", max_length=200)
    description = models.TextField("Описание")
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="recipes",
        verbose_name="Категория",
    )
    tags = models.ManyToManyField(
        Tag,
        blank=True,
        related_name="recipes",
        verbose_name="Теги",
    )
    cooking_time = models.PositiveIntegerField(
        "Время приготовления (в минутах)",
        validators=[MinValueValidator(1)],
    )
    servings = models.PositiveIntegerField(
        "Количество порций",
        validators=[MinValueValidator(1)],
    )
    created_at = models.DateTimeField("Дата создания", auto_now_add=True)
    updated_at = models.DateTimeField("Дата обновления", auto_now=True)

    def __str__(self):
        return self.title

    class Meta:
        verbose_name = "Рецепт"
        verbose_name_plural = "Рецепты"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["created_at"]),
            models.Index(fields=["cooking_time"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(cooking_time__gte=1),
                name="recipe_cooking_time_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(servings__gte=1),
                name="recipe_servings_positive",
            ),
        ]


class RecipeIngredient(models.Model):
    UNIT_CHOICES = [
        ("g", "г"),
        ("kg", "кг"),
        ("ml", "мл"),
        ("l", "л"),
        ("pcs", "шт"),
        ("tbsp", "ст. л."),
        ("tsp", "ч. л."),
        ("pinch", "щепотка"),
        ("to_taste", "по вкусу"),
    ]

    recipe = models.ForeignKey(
        Recipe,
        on_delete=models.CASCADE,
        related_name="ingredients",
        verbose_name="Рецепт",
    )
    ingredient = models.ForeignKey(
        Ingredient,
        on_delete=models.PROTECT,
        related_name="recipe_ingredients",
        verbose_name="Ингредиент",
    )
    amount = models.DecimalField(
        "Количество",
        max_digits=8,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    unit = models.CharField(
        "Единица измерения",
        max_length=10,
        choices=UNIT_CHOICES,
    )

    def __str__(self):
        return f"{self.ingredient} ({self.amount} {self.get_unit_display()})"

    class Meta:
        verbose_name = "Ингредиент рецепта"
        verbose_name_plural = "Ингредиенты рецепта"
        constraints = [
            models.UniqueConstraint(
                fields=["recipe", "ingredient"],
                name="unique_recipe_ingredient",
            ),
            models.CheckConstraint(
                condition=models.Q(amount__gt=0),
                name="recipe_ingredient_amount_positive",
            ),
        ]


class RecipeStep(models.Model):
    recipe = models.ForeignKey(
        Recipe,
        on_delete=models.CASCADE,
        related_name="steps",
        verbose_name="Рецепт",
    )
    order = models.PositiveIntegerField(
        "Порядок",
        validators=[MinValueValidator(1)],
    )
    text = models.TextField("Описание шага")

    def __str__(self):
        return f"Шаг {self.order} для {self.recipe}"

    class Meta:
        verbose_name = "Шаг рецепта"
        verbose_name_plural = "Шаги рецепта"
        ordering = ["order"]
        constraints = [
            models.UniqueConstraint(
                fields=["recipe", "order"],
                name="unique_recipe_step_order",
            ),
            models.CheckConstraint(
                condition=models.Q(order__gte=1),
                name="recipe_step_order_positive",
            ),
        ]


class RecipeImage(models.Model):
    recipe = models.ForeignKey(
        Recipe,
        on_delete=models.CASCADE,
        related_name="recipe_images",
        verbose_name="Рецепт",
    )
    image = models.ImageField("Изображение", upload_to=recipe_image_path)
    position = models.PositiveIntegerField("Позиция", default=0)
    created_at = models.DateTimeField("Дата создания", auto_now_add=True)

    def __str__(self):
        return f"Изображение для {self.recipe}"

    class Meta:
        verbose_name = "Изображение рецепта"
        verbose_name_plural = "Изображения рецепта"
        ordering = ["position", "id"]