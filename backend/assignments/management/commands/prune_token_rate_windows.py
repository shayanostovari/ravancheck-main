from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from assignments.models import TokenAccessWindow


class Command(BaseCommand):
    help = "Remove idle patient-runner rate-limit windows older than one day."

    def handle(self, *args, **options):
        cutoff = timezone.now() - timedelta(days=1)
        deleted, _ = TokenAccessWindow.objects.filter(updated_at__lt=cutoff).delete()
        self.stdout.write(self.style.SUCCESS(f"Removed {deleted} idle token rate-limit rows."))
