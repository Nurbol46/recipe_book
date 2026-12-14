from django.contrib import admin

from app.interactions.models import Comment, Favorite, Rating


@admin.register(Favorite)
class FavoriteAdmin(admin.ModelAdmin):
    list_display = ("user", "recipe", "created_at")
    raw_id_fields = ("user", "recipe")
    list_select_related = ("user", "recipe")


@admin.register(Rating)
class RatingAdmin(admin.ModelAdmin):
    list_display = ("user", "recipe", "value", "updated_at")
    list_filter = ("value",)
    raw_id_fields = ("user", "recipe")
    list_select_related = ("user", "recipe")


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ("user", "recipe", "short_text", "created_at")
    search_fields = ("text", "user__username")
    raw_id_fields = ("user", "recipe")
    list_select_related = ("user", "recipe")

    @admin.display(description="Текст")
    def short_text(self, obj):
        return obj.text[:60]