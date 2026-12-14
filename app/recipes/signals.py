from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver

from app.recipes.models import RecipeImage


@receiver(post_delete, sender=RecipeImage)
def delete_image_file(sender, instance, **kwargs):
    if instance.image:
        # on_commit: если транзакция откатится, файл останется на месте
        transaction.on_commit(lambda: instance.image.delete(save=False))