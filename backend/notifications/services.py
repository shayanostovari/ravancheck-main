from .models import NotificationOutbox


def queue_assignment_completed(assignment):
    """Queue a minimal completion notice in the caller's transaction.

    The recipient is resolved at delivery time. The queued payload intentionally
    contains no patient contact details, answers, scores, or interpretations.
    No live SMS provider is configured in this project scope.
    """
    assessment = assignment.version.assessment
    _, created = NotificationOutbox.objects.get_or_create(
        assignment=assignment,
        kind=NotificationOutbox.Kind.ASSIGNMENT_COMPLETED,
        channel=NotificationOutbox.Channel.SMS,
        defaults={
            "recipient_id": assignment.owner_id,
            "payload": {
                "assignmentId": str(assignment.pk),
                "assessmentCode": assessment.code,
                "event": "assessment_completed",
            },
        },
    )
    return created
