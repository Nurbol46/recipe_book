
import uuid
from pathlib import Path

from django.db import models
from django.contrib.auth.models import AbstractUser
from django.db.models.functions import Lower


def user_avatar_path(instance, filename):
    extension = Path(filename).suffix.lower()
    return f"user_avatars/{uuid.uuid4().hex}{extension}"


class User(AbstractUser):
    email = models.EmailField(
        "Email",
        blank=False,
    )
    about = models.CharField(
        "О себе",
        max_length=300,
        blank=True,
    )
    avatar = models.ImageField(
        "Аватар",
        upload_to=user_avatar_path,
        blank=True,
        null=True,
    )

    def __str__(self):
        return self.username

    class Meta:
        verbose_name = "Пользователь"
        verbose_name_plural = "Пользователи"

        constraints = [
            models.UniqueConstraint(
                Lower("email"),
                name="unique_user_email_ci",
            ),
            models.UniqueConstraint(
                Lower("username"),
                name="unique_username_ci",
            ),
        ]
