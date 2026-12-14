from rest_framework.permissions import BasePermission


class IsCommentAuthorOrStaffForDelete(BasePermission):
    """PATCH — только автор. DELETE — автор или персонал."""

    def has_object_permission(self, request, view, obj):
        if request.method == "DELETE":
            return obj.user_id == request.user.id or request.user.is_staff
        return obj.user_id == request.user.id