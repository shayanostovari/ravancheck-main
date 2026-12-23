from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Create synthetic, hidden staging acceptance accounts and the nonclinical runner fixture."

    def add_arguments(self, parser):
        parser.add_argument("--psychologist-mobile", required=True)
        parser.add_argument("--clinic-manager-mobile")
        parser.add_argument("--clinic-psychologist-mobiles", nargs=4, metavar="MOBILE")
        parser.add_argument("--include-support-category", action="store_true")

    def handle(self, *args, **options):
        if settings.DEBUG or not getattr(settings, "ALLOW_STAGING_SYNTHETIC_ASSESSMENT_EXECUTION", False):
            raise CommandError("This command is available only in the explicitly configured private staging environment.")
        call_command(
            "setup_local_acceptance",
            psychologist_mobile=options["psychologist_mobile"],
            clinic_manager_mobile=options["clinic_manager_mobile"],
            clinic_psychologist_mobiles=options["clinic_psychologist_mobiles"],
            include_support_category=options["include_support_category"],
            stdout=self.stdout,
        )
