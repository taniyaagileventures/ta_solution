from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    ChangePasswordView,
    LoginResendView,
    LoginVerifyView,
    LoginView,
    MeView,
    RegisterOrganizationView,
    RegisterResendView,
    RegisterVerifyView,
)

urlpatterns = [
    path("register-organization/", RegisterOrganizationView.as_view()),
    path("register-organization/verify/", RegisterVerifyView.as_view()),
    path("register-organization/resend/", RegisterResendView.as_view()),
    path("login/", LoginView.as_view()),
    path("login/verify/", LoginVerifyView.as_view()),
    path("login/resend/", LoginResendView.as_view()),
    path("refresh/", TokenRefreshView.as_view()),
    path("me/", MeView.as_view()),
    path("change-password/", ChangePasswordView.as_view()),
]
