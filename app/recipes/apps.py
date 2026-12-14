from django.apps import AppConfig


class RecipesConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "app.recipes"

    def ready(self):
        from app.recipes import signals  # noqa: F401