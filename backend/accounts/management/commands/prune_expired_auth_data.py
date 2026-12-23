from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from accounts.models import AuthContext, OtpChallenge


class Command(BaseCommand):
    help = "Remove expired OTP challenges and consumed or expired authentication contexts."

    def handle(self, *args, **options):
        cutoff = timezone.now() - timedelta(hours=24)
        challenges, _ = OtpChallenge.objects.filter(
            Q(expires_at__lt=cutoff) | Q(consumed_at__lt=cutoff),
        ).delete()
        contexts, _ = AuthContext.objects.filter(
            Q(expires_at__lt=cutoff) | Q(consumed_at__lt=cutoff),
        ).delete()
        self.stdout.write(f"Removed {challenges} OTP challenges and {contexts} authentication contexts.")
