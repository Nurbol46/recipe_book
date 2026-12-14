from django.urls import path

from app.interactions import views

urlpatterns = [
    path(
        'recipes/<int:recipe_id>/favorite/',
        views.FavoriteView.as_view(),
        name='recipe-favorite',
    ),
    path(
        'recipes/<int:recipe_id>/rating/',
        views.RatingView.as_view(),
        name='recipe-rating',
    ),
    path(
        'recipes/<int:recipe_id>/comments/',
        views.RecipeCommentListCreateView.as_view(),
        name='recipe-comments',
    ),
    path(
        'comments/<int:pk>/',
        views.CommentDetailView.as_view(),
        name='comment-detail',
    ),
]