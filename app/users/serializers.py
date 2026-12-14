
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from app.interactions.models import Comment, Favorite, Rating
from app.recipes.models import Recipe

User = get_user_model()


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True,
        required=True
    )

    password2 = serializers.CharField(
        write_only=True,
        required=True
    )

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "password",
            "password2",
        )
        read_only_fields = ("id",)

    def validate_username(self, value):
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError(
                "Пользователь с таким username уже существует."
            )

        return value

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "Пользователь с таким email уже зарегистрирован."
            )

        return value.lower()

    def validate(self, attrs):
        if attrs["password"] != attrs["password2"]:
            raise serializers.ValidationError({
                "password2": "Пароли не совпадают."
            })

        candidate = User(
            username=attrs["username"],
            email=attrs["email"],
        )

        validate_password(attrs["password"], user=candidate)

        return attrs

    def create(self, validated_data):
        validated_data.pop("password2")
        password = validated_data.pop("password")

        user = User(**validated_data)

        user.is_staff = False
        user.is_superuser = False

        user.set_password(password)
        user.save()

        return user


class UserProfileSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    favorites_count = serializers.SerializerMethodField()
    ratings_count = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "about",
            "avatar",
            "date_joined",
            "is_staff",
            "is_superuser",
            "role",
            "favorites_count",
            "ratings_count",
            "comments_count",
        )
        read_only_fields = (
            "id",
            "date_joined",
            "is_staff",
            "is_superuser",
            "role",
            "favorites_count",
            "ratings_count",
            "comments_count",
        )

    @extend_schema_field(serializers.ChoiceField(choices=("editor", "user")))
    def get_role(self, user) -> str:
        return "editor" if user.is_staff or user.is_superuser else "user"

    @extend_schema_field(serializers.IntegerField())
    def get_favorites_count(self, user) -> int:
        return Favorite.objects.filter(user=user).count()

    @extend_schema_field(serializers.IntegerField())
    def get_ratings_count(self, user) -> int:
        return Rating.objects.filter(user=user).count()

    @extend_schema_field(serializers.IntegerField())
    def get_comments_count(self, user) -> int:
        return Comment.objects.filter(user=user).count()

    def validate_username(self, value):
        user = self.instance

        if User.objects.filter(
            username__iexact=value
        ).exclude(pk=user.pk).exists():
            raise serializers.ValidationError(
                "Этот username уже занят."
            )

        return value

    def validate_email(self, value):
        user = self.instance

        if User.objects.filter(
            email__iexact=value
        ).exclude(pk=user.pk).exists():
            raise serializers.ValidationError(
                "Этот email уже используется."
            )

        return value.lower()

    def validate_avatar(self, value):
        if value is None:
            return value
        if value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Файл больше 5 МБ.")
        if getattr(value, "content_type", None) not in {
            "image/jpeg",
            "image/png",
            "image/webp",
        }:
            raise serializers.ValidationError(
                "Допустимы только JPEG, PNG и WebP."
            )
        return value

    def update(self, instance, validated_data):
        old_avatar_name = instance.avatar.name if instance.avatar else None
        avatar_storage = instance.avatar.storage if instance.avatar else None
        instance = super().update(instance, validated_data)

        new_avatar_name = instance.avatar.name if instance.avatar else None
        if (
            old_avatar_name
            and old_avatar_name != new_avatar_name
            and avatar_storage
        ):
            transaction.on_commit(
                lambda: avatar_storage.delete(old_avatar_name)
            )
        return instance


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )
    new_password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )
    new_password2 = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
    )

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError(
                "Текущий пароль указан неверно."
            )
        return value

    def validate_new_password(self, value):
        try:
            validate_password(value, user=self.context["request"].user)
        except DjangoValidationError as error:
            raise serializers.ValidationError(error.messages) from error
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["new_password2"]:
            raise serializers.ValidationError({
                "new_password2": "Новые пароли не совпадают."
            })
        if attrs["new_password"] == attrs["current_password"]:
            raise serializers.ValidationError({
                "new_password": "Новый пароль должен отличаться от текущего."
            })
        return attrs


class PasswordChangeResponseSerializer(serializers.Serializer):
    access = serializers.CharField(read_only=True)
    refresh = serializers.CharField(read_only=True)
    detail = serializers.CharField(read_only=True)


class ProfileRecipeSummarySerializer(serializers.ModelSerializer):
    main_image = serializers.SerializerMethodField()

    class Meta:
        model = Recipe
        fields = ("id", "title", "main_image", "cooking_time", "servings")
        read_only_fields = fields

    @extend_schema_field(serializers.URLField(allow_null=True))
    def get_main_image(self, recipe) -> str | None:
        images = list(recipe.recipe_images.all())
        if not images:
            return None
        image_url = images[0].image.url
        request = self.context.get("request")
        return request.build_absolute_uri(image_url) if request else image_url


class ProfileFavoriteSerializer(serializers.ModelSerializer):
    recipe = ProfileRecipeSummarySerializer(read_only=True)

    class Meta:
        model = Favorite
        fields = ("id", "recipe", "created_at")
        read_only_fields = fields


class ProfileRatingSerializer(serializers.ModelSerializer):
    recipe = ProfileRecipeSummarySerializer(read_only=True)

    class Meta:
        model = Rating
        fields = ("id", "recipe", "value", "created_at", "updated_at")
        read_only_fields = fields


class ProfileCommentSerializer(serializers.ModelSerializer):
    recipe = ProfileRecipeSummarySerializer(read_only=True)

    class Meta:
        model = Comment
        fields = ("id", "recipe", "text", "created_at", "updated_at")
        read_only_fields = fields


class UserReadSerializer(serializers.ModelSerializer):

    class Meta:
        model = User
        fields = ("id", "username")
        read_only_fields = fields


class LoginSerializer(TokenObtainPairSerializer):
    pass


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField(
        required=True,
        write_only=True,
    )
