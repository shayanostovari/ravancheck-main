from __future__ import annotations

import logging
import re


_RUNNER_CREDENTIAL_PATH = re.compile(
    r"(?P<prefix>/(?:api/v1/)?runner/(?:media/)?)[^/?#\s]+",
    re.IGNORECASE,
)


def _redact(value):
    if isinstance(value, str):
        return _RUNNER_CREDENTIAL_PATH.sub(r"\g<prefix>[redacted]", value)
    if isinstance(value, tuple):
        return tuple(_redact(item) for item in value)
    if isinstance(value, list):
        return [_redact(item) for item in value]
    if isinstance(value, dict):
        return {_redact(key): _redact(item) for key, item in value.items()}
    return value


class RedactRunnerCredentialPaths(logging.Filter):
    """Remove bearer tokens and signed image grants from Django HTTP logs."""

    def filter(self, record):
        record.msg = _redact(record.msg)
        record.args = _redact(record.args)
        return True
