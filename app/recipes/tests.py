from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase


User = get_user_model()


class SuperuserRecipePermissionsTests(APITestCase):
    def test_superuser_can_create_recipe_category(self):
        user = User.objects.create_user(
            username="superuser-editor",
            email="superuser-editor@example.test",
            password="Original-password-42!",
            is_superuser=True,
        )
        self.client.force_authenticate(user=user)

        response = self.client.post(
            "/api/v1/categories/",
            {"name": "Новая категория", "slug": "new-category"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
