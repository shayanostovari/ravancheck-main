from django.urls import path

from .views import (
    AuthContextView,
    DevOtpOutboxView,
    LoginOtpRequestView,
    LoginOtpVerifyView,
    LogoutView,
    PasswordLoginView,
    PasswordResetView,
    RecoveryOtpRequestView,
    RecoveryOtpVerifyView,
    RegistrationCompleteView,
    RegistrationOtpRequestView,
    RegistrationOtpVerifyView,
    SessionView,
)
from .profile_views import branding, branding_logo, branding_remove, branding_upload, password_change, profile, profile_photo, profile_update, security

urlpatterns = [
    path("profile/", profile, name="account-profile"),
    path("profile/update/", profile_update, name="account-profile-update"),
    path("profile/photo/", profile_photo, name="account-profile-photo"),
    path("security/", security, name="account-security"),
    path("security/password/", password_change, name="account-password"),
    path("branding/", branding, name="account-branding"),
    path("branding/logo/", branding_logo, name="account-branding-logo"),
    path("branding/logo/upload/", branding_upload, name="account-branding-upload"),
    path("branding/logo/remove/", branding_remove, name="account-branding-remove"),
    path("context/", AuthContextView.as_view(), name="auth-context"),
    path("session/", SessionView.as_view(), name="auth-session"),
    path("login/otp/request/", LoginOtpRequestView.as_view(), name="login-otp-request"),
    path("login/otp/verify/", LoginOtpVerifyView.as_view(), name="login-otp-verify"),
    path("login/password/", PasswordLoginView.as_view(), name="login-password"),
    path("register/otp/request/", RegistrationOtpRequestView.as_view(), name="register-otp-request"),
    path("register/otp/verify/", RegistrationOtpVerifyView.as_view(), name="register-otp-verify"),
    path("register/complete/", RegistrationCompleteView.as_view(), name="register-complete"),
    path("recovery/otp/request/", RecoveryOtpRequestView.as_view(), name="recovery-otp-request"),
    path("recovery/otp/verify/", RecoveryOtpVerifyView.as_view(), name="recovery-otp-verify"),
    path("recovery/password/reset/", PasswordResetView.as_view(), name="recovery-password-reset"),
    path("logout/", LogoutView.as_view(), name="logout"),
    path("dev/otp/<uuid:challenge_id>/", DevOtpOutboxView.as_view(), name="dev-otp-outbox"),
]
