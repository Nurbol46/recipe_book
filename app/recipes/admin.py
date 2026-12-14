from django.contrib import admin
from django.utils.html import format_html

from app.recipes.models import (
    Category,
    Ingredient,
    Recipe,
    RecipeImage,
    RecipeIngredient,
    RecipeStep,
    Tag,
)


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug")
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    list_display = ("name", "slug")
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Ingredient)
class IngredientAdmin(admin.ModelAdmin):
    list_display = ("name",)
    search_fields = ("name",)  # нужно для autocomplete в инлайне рецепта


class RecipeIngredientInline(admin.TabularInline):
    model = RecipeIngredient
    extra = 1
    autocomplete_fields = ("ingredient",)


class RecipeStepInline(admin.TabularInline):
    model = RecipeStep
    extra = 1


class RecipeImageInline(admin.TabularInline):
    model = RecipeImage
    extra = 0
    max_num = 10  # лимит из ТЗ
    fields = ("image", "preview", "position")
    readonly_fields = ("preview",)

    @admin.display(description="Превью")
    def preview(self, obj):
        if obj.pk and obj.image:
            return format_html(
                '<img src="{}" style="max-height: 80px;">', obj.image.url
            )
        return "—"


@admin.register(Recipe)
class RecipeAdmin(admin.ModelAdmin):
    list_display = (
        "title", "category", "author", "cooking_time", "servings",
        "created_at",
    )
    list_filter = ("category", "tags")
    search_fields = ("title",)
    filter_horizontal = ("tags",)
    autocomplete_fields = ("category",)
    raw_id_fields = ("author",)
    readonly_fields = ("created_at", "updated_at")
    list_select_related = ("category", "author")
    inlines = (RecipeIngredientInline, RecipeStepInline, RecipeImageInline)

    def save_model(self, request, obj, form, change):
        # рецепт, созданный в админке, получает автора автоматически
        if not change and obj.author is None:
            obj.author = request.user
        super().save_model(request, obj, form, change)