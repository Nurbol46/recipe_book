from rest_framework import serializers

from app.interactions.models import Comment, Favorite, Rating


class FavoriteSerializer(serializers.ModelSerializer):
    """Только для вывода (например, список «мои избранные»)."""

    class Meta:
        model = Favorite
        fields = ("id", "recipe", "created_at")
        read_only_fields = fields


class RatingSerializer(serializers.ModelSerializer):
    """В теле запроса только value."""

    class Meta:
        model = Rating
        fields = ("value",)


class CommentAuthorSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    username = serializers.CharField(read_only=True)


class CommentSerializer(serializers.ModelSerializer):
    user = CommentAuthorSerializer(read_only=True)

    class Meta:
        model = Comment
        fields = ("id", "user", "text", "created_at", "updated_at")
        read_only_fields = ("id", "created_at", "updated_at")

