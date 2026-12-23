from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.models import OtpRequestWindow


class Command(BaseCommand):
    help = "Remove expired OTP request throttle windows."

    def handle(self, *args, **options):
        cutoff = timezone.now() - timedelta(hours=25)
        deleted, _ = OtpRequestWindow.objects.filter(last_requested_at__lt=cutoff).delete()
        self.stdout.write(f"Removed {deleted} expired OTP request window rows.")
