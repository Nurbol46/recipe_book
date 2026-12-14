from django.urls import path
from rest_framework.routers import SimpleRouter

from app.recipes import views

router = SimpleRouter()
router.register("recipes", views.RecipeViewSet, basename="recipe")
router.register("categories", views.CategoryViewSet, basename="category")
router.register("tags", views.TagViewSet, basename="tag")
router.register("ingredients", views.IngredientViewSet, basename="ingredient")

urlpatterns = router.urls + [
    path(
        "recipes/<int:recipe_id>/images/",
        views.RecipeImageCreateView.as_view(),
        name="recipe-image-create",
    ),
    path(
        "recipes/<int:recipe_id>/images/<int:image_id>/",
        views.RecipeImageDestroyView.as_view(),
        name="recipe-image-delete",
    ),
]