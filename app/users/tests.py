from io import BytesIO
import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from app.interactions.models import Comment, Favorite, Rating
from app.recipes.models import Category, Recipe

User = get_user_model()


class PasswordChangeTests(APITestCase):
    password_change_url = "/api/v1/users/change-password/"
    refresh_url = "/api/v1/users/refresh/"
    profile_url = "/api/v1/users/profile/"

    def setUp(self):
        self.user = User.objects.create_user(
            username="recipe-user",
            email="recipe-user@example.test",
            password="Original-password-42!",
        )
        self.old_refresh = RefreshToken.for_user(self.user)
        self.old_access = str(self.old_refresh.access_token)
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {self.old_access}"
        )

    def test_password_change_rotates_tokens_and_blacklists_old_refresh(self):
        response = self.client.post(
            self.password_change_url,
            {
                "current_password": "Original-password-42!",
                "new_password": "New-password-93!",
                "new_password2": "New-password-93!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("New-password-93!"))
        self.assertEqual(
            set(response.data),
            {"access", "refresh", "detail"},
        )

        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {response.data['access']}"
        )
        profile_response = self.client.get(self.profile_url)
        self.assertEqual(profile_response.status_code, status.HTTP_200_OK)

        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {self.old_access}"
        )
        expired_access_response = self.client.get(self.profile_url)
        self.assertEqual(
            expired_access_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        old_refresh_response = self.client.post(
            self.refresh_url,
            {"refresh": str(self.old_refresh)},
            format="json",
        )
        self.assertEqual(
            old_refresh_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        new_refresh_response = self.client.post(
            self.refresh_url,
            {"refresh": response.data["refresh"]},
            format="json",
        )
        self.assertEqual(
            new_refresh_response.status_code,
            status.HTTP_200_OK,
        )

    def test_password_change_profile_alias_is_available(self):
        response = self.client.post(
            "/api/v1/users/profile/change-password/",
            {
                "current_password": "Original-password-42!",
                "new_password": "New-password-93!",
                "new_password2": "New-password-93!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)

    def test_wrong_current_password_does_not_change_password(self):
        response = self.client.post(
            self.password_change_url,
            {
                "current_password": "incorrect",
                "new_password": "New-password-93!",
                "new_password2": "New-password-93!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("current_password", response.data)
        self.assertTrue(self.user.check_password("Original-password-42!"))

    def test_mismatched_new_passwords_are_rejected(self):
        response = self.client.post(
            self.password_change_url,
            {
                "current_password": "Original-password-42!",
                "new_password": "New-password-93!",
                "new_password2": "Different-password-93!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("new_password2", response.data)
        self.assertTrue(self.user.check_password("Original-password-42!"))

    def test_django_password_validators_are_applied(self):
        response = self.client.post(
            self.password_change_url,
            {
                "current_password": "Original-password-42!",
                "new_password": "password",
                "new_password2": "password",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("new_password", response.data)
        self.assertTrue(self.user.check_password("Original-password-42!"))


class UserProfileTests(APITestCase):
    profile_url = "/api/v1/users/profile/"

    def setUp(self):
        self.user = User.objects.create_user(
            username="profile-user",
            email="profile-user@example.test",
            password="Original-password-42!",
        )
        self.other_user = User.objects.create_user(
            username="other-user",
            email="other-user@example.test",
            password="Original-password-42!",
        )
        self.category = Category.objects.create(
            name="Профильная категория",
            slug="profile-category",
        )
        self.recipe = Recipe.objects.create(
            title="Рецепт пользователя",
            description="Описание рецепта",
            category=self.category,
            cooking_time=20,
            servings=2,
            author=self.user,
        )
        self.other_recipe = Recipe.objects.create(
            title="Чужой рецепт",
            description="Описание рецепта",
            category=self.category,
            cooking_time=25,
            servings=3,
            author=self.other_user,
        )
        self.client.force_authenticate(user=self.user)

    def test_profile_returns_read_only_role_and_own_activity_counts(self):
        Favorite.objects.create(user=self.user, recipe=self.recipe)
        Rating.objects.create(user=self.user, recipe=self.recipe, value=5)
        Comment.objects.create(
            user=self.user,
            recipe=self.recipe,
            text="Мой комментарий",
        )
        Favorite.objects.create(user=self.other_user, recipe=self.other_recipe)
        Rating.objects.create(
            user=self.other_user,
            recipe=self.other_recipe,
            value=4,
        )
        Comment.objects.create(
            user=self.other_user,
            recipe=self.other_recipe,
            text="Чужой комментарий",
        )

        response = self.client.get(self.profile_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["role"], "user")
        self.assertFalse(response.data["is_staff"])
        self.assertFalse(response.data["is_superuser"])
        self.assertEqual(response.data["favorites_count"], 1)
        self.assertEqual(response.data["ratings_count"], 1)
        self.assertEqual(response.data["comments_count"], 1)
        self.assertIn("date_joined", response.data)

    def test_superuser_profile_role_is_editor(self):
        self.user.is_superuser = True
        self.user.save(update_fields=["is_superuser"])

        response = self.client.get(self.profile_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["role"], "editor")

    def test_profile_patch_updates_only_allowed_fields(self):
        response = self.client.patch(
            self.profile_url,
            {
                "username": "updated-profile-user",
                "email": "UPDATED@example.test",
                "first_name": "Алия",
                "last_name": "Иванова",
                "about": "Коротко обо мне",
                "is_staff": True,
                "is_superuser": True,
                "role": "editor",
                "favorites_count": 999,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.username, "updated-profile-user")
        self.assertEqual(self.user.email, "updated@example.test")
        self.assertEqual(self.user.first_name, "Алия")
        self.assertEqual(self.user.last_name, "Иванова")
        self.assertEqual(self.user.about, "Коротко обо мне")
        self.assertFalse(self.user.is_staff)
        self.assertFalse(self.user.is_superuser)
        self.assertEqual(response.data["role"], "user")
        self.assertEqual(response.data["favorites_count"], 0)

    def test_profile_patch_rejects_case_insensitive_duplicate_username_and_email(self):
        username_response = self.client.patch(
            self.profile_url,
            {"username": "OTHER-USER"},
            format="json",
        )
        email_response = self.client.patch(
            self.profile_url,
            {"email": "OTHER-USER@EXAMPLE.TEST"},
            format="json",
        )

        self.assertEqual(
            username_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertIn("username", username_response.data)
        self.assertEqual(
            email_response.status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertIn("email", email_response.data)

    def test_activity_endpoints_return_only_authenticated_users_items(self):
        Favorite.objects.create(user=self.user, recipe=self.recipe)
        Rating.objects.create(user=self.user, recipe=self.recipe, value=5)
        Comment.objects.create(
            user=self.user,
            recipe=self.recipe,
            text="Мой комментарий",
        )
        Favorite.objects.create(user=self.other_user, recipe=self.other_recipe)
        Rating.objects.create(
            user=self.other_user,
            recipe=self.other_recipe,
            value=4,
        )
        Comment.objects.create(
            user=self.other_user,
            recipe=self.other_recipe,
            text="Чужой комментарий",
        )

        for endpoint in ("favorites", "ratings", "comments"):
            with self.subTest(endpoint=endpoint):
                response = self.client.get(
                    f"{self.profile_url}{endpoint}/"
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.data["count"], 1)
                self.assertEqual(len(response.data["results"]), 1)
                self.assertEqual(
                    response.data["results"][0]["recipe"]["id"],
                    self.recipe.id,
                )

    def test_activity_endpoints_support_pagination(self):
        Favorite.objects.create(user=self.user, recipe=self.recipe)
        Favorite.objects.create(user=self.user, recipe=self.other_recipe)

        first_page = self.client.get(
            f"{self.profile_url}favorites/?page=1&page_size=1"
        )
        second_page = self.client.get(
            f"{self.profile_url}favorites/?page=2&page_size=1"
        )

        self.assertEqual(first_page.status_code, status.HTTP_200_OK)
        self.assertEqual(first_page.data["count"], 2)
        self.assertEqual(len(first_page.data["results"]), 1)
        self.assertIsNotNone(first_page.data["next"])
        self.assertEqual(second_page.status_code, status.HTTP_200_OK)
        self.assertEqual(len(second_page.data["results"]), 1)
        self.assertIsNone(second_page.data["next"])

    def test_avatar_upload_and_removal(self):
        temporary_media = tempfile.TemporaryDirectory()
        self.addCleanup(temporary_media.cleanup)
        settings_override = override_settings(MEDIA_ROOT=temporary_media.name)
        settings_override.enable()
        self.addCleanup(settings_override.disable)
        image_buffer = BytesIO()
        Image.new("RGB", (1, 1), color="white").save(image_buffer, format="PNG")
        image = SimpleUploadedFile(
            "avatar.png",
            image_buffer.getvalue(),
            content_type="image/png",
        )

        with self.captureOnCommitCallbacks(execute=True):
            upload_response = self.client.patch(
                self.profile_url,
                {"avatar": image},
                format="multipart",
            )
        self.assertEqual(
            upload_response.status_code,
            status.HTTP_200_OK,
            upload_response.data,
        )
        self.user.refresh_from_db()
        uploaded_avatar_name = self.user.avatar.name
        self.assertTrue(self.user.avatar.storage.exists(uploaded_avatar_name))

        with self.captureOnCommitCallbacks(execute=True):
            remove_response = self.client.patch(
                self.profile_url,
                {"avatar": None},
                format="json",
            )
        self.assertEqual(remove_response.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertFalse(self.user.avatar)
        self.assertFalse(self.user.avatar.storage.exists(uploaded_avatar_name))
