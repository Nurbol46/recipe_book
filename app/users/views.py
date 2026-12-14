from django.db import transaction
from django.db.models import Prefetch
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)

from app.users.serializers import (
    RegisterSerializer,
    UserProfileSerializer,
    LoginSerializer,
    LogoutSerializer,
    PasswordChangeSerializer,
    PasswordChangeResponseSerializer,
    ProfileCommentSerializer,
    ProfileFavoriteSerializer,
    ProfileRatingSerializer,
)
from app.interactions.models import Comment, Favorite, Rating
from app.recipes.models import RecipeImage


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    permission_classes = [permissions.AllowAny]


class RefreshView(TokenRefreshView):
    permission_classes = [permissions.AllowAny]


class LogoutView(APIView):
    serializer_class = LogoutSerializer
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            refresh_token = RefreshToken(
                serializer.validated_data["refresh"]
            )

            # Проверяем, что Refresh Token принадлежит
            # текущему авторизованному пользователю
            if str(refresh_token["user_id"]) != str(request.user.pk):
                return Response(
                    {
                        "detail": (
                            "Этот токен не принадлежит "
                            "текущему пользователю."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            # Добавляем Refresh Token в blacklist
            refresh_token.blacklist()

        except TokenError:
            return Response(
                {"detail": "Недействительный или просроченный Refresh Token."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {"detail": "Вы успешно вышли из аккаунта."},
            status=status.HTTP_205_RESET_CONTENT,
        )


class UserProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserProfileSerializer
    permission_classes = [permissions.IsAuthenticated]

    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return self.request.user


class UserFavoritesListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ProfileFavoriteSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Favorite.objects.none()
        return (
            Favorite.objects.filter(user=self.request.user)
            .select_related("recipe")
            .prefetch_related(
                Prefetch(
                    "recipe__recipe_images",
                    queryset=RecipeImage.objects.order_by("position", "id"),
                )
            )
            .order_by("-created_at")
        )


class UserRatingsListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ProfileRatingSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Rating.objects.none()
        return (
            Rating.objects.filter(user=self.request.user)
            .select_related("recipe")
            .prefetch_related(
                Prefetch(
                    "recipe__recipe_images",
                    queryset=RecipeImage.objects.order_by("position", "id"),
                )
            )
            .order_by("-updated_at")
        )


class UserCommentsListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ProfileCommentSerializer

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return Comment.objects.none()
        return (
            Comment.objects.filter(user=self.request.user)
            .select_related("recipe")
            .prefetch_related(
                Prefetch(
                    "recipe__recipe_images",
                    queryset=RecipeImage.objects.order_by("position", "id"),
                )
            )
            .order_by("-created_at")
        )


class PasswordChangeView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = PasswordChangeSerializer

    @extend_schema(
        request=PasswordChangeSerializer,
        responses={status.HTTP_200_OK: PasswordChangeResponseSerializer},
    )
    @transaction.atomic
    def post(self, request):
        serializer = PasswordChangeSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)

        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])

        outstanding_tokens = OutstandingToken.objects.filter(
            user=request.user
        )
        for outstanding_token in outstanding_tokens:
            BlacklistedToken.objects.get_or_create(token=outstanding_token)

        refresh_token = RefreshToken.for_user(request.user)
        return Response({
            "access": str(refresh_token.access_token),
            "refresh": str(refresh_token),
            "detail": "Пароль успешно изменён.",
        })

