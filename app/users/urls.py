from django.urls import path

from app.users.views import (
    LoginView,
    LogoutView,
    PasswordChangeView,
    RefreshView,
    RegisterView,
    UserCommentsListView,
    UserFavoritesListView,
    UserProfileView,
    UserRatingsListView,
)


urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", LoginView.as_view(), name="login"),
    path("refresh/", RefreshView.as_view(), name="refresh"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("profile/", UserProfileView.as_view(), name="profile"),
    path(
        "profile/change-password/",
        PasswordChangeView.as_view(),
        name="profile-change-password",
    ),
    path(
        "profile/favorites/",
        UserFavoritesListView.as_view(),
        name="profile-favorites",
    ),
    path(
        "profile/ratings/",
        UserRatingsListView.as_view(),
        name="profile-ratings",
    ),
    path(
        "profile/comments/",
        UserCommentsListView.as_view(),
        name="profile-comments",
    ),
    path(
        "change-password/",
        PasswordChangeView.as_view(),
        name="change-password",
    ),
]
