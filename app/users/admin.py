from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from app.users.models import User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = (
        "username", "email", "is_staff", "is_active", "date_joined",
    )
    list_filter = ("is_staff", "is_superuser", "is_active")
    search_fields = ("username", "email")
    # email обязателен по ТЗ, поэтому он есть и в форме создания
    add_fieldsets = UserAdmin.add_fieldsets + (
        (None, {"fields": ("email",)}),
    )