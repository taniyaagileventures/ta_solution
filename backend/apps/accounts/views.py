from django.conf import settings
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.organizations.permissions import HasOrganization
from apps.organizations.serializers import me_payload

from . import otp, services
from .emails import EmailDeliveryError, send_otp_email
from .models import EmailChallenge
from .serializers import (
    ChallengeSerializer,
    ChangePasswordSerializer,
    LoginSerializer,
    OTPVerifySerializer,
    RegisterOrganizationSerializer,
)

SIGNUP = EmailChallenge.Purpose.SIGNUP
LOGIN = EmailChallenge.Purpose.LOGIN


class PublicView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get_authenticate_header(self, request):
        return "Bearer"  # makes failed credentials a 401 rather than a 403


def challenge_response(challenge: EmailChallenge, *, email: str) -> Response:
    """What the client needs to show the "enter your code" step."""
    return Response(
        {
            "challenge_id": str(challenge.id),
            "email": email,
            "expires_in": settings.OTP_TTL_SECONDS,
            "resend_in": settings.OTP_RESEND_COOLDOWN_SECONDS,
        }
    )


def session_response(user, *, status_code=status.HTTP_200_OK) -> Response:
    refresh = RefreshToken.for_user(user)
    return Response(
        {"access": str(refresh.access_token), "refresh": str(refresh), "user": me_payload(user)},
        status=status_code,
    )


# --- Sign-up: verify the email address before the organization exists ---------------------------------------------


class RegisterOrganizationView(PublicView):
    """Step 1: validate the sign-up and email a code. Nothing is created yet."""

    def post(self, request):
        serializer = RegisterOrganizationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payload = serializer.to_payload()

        challenge, code = otp.issue(SIGNUP, payload["email"], payload=payload)
        try:
            send_otp_email(payload["email"], code, purpose=SIGNUP)
        except EmailDeliveryError:
            challenge.delete()
            raise
        return challenge_response(challenge, email=payload["email"])


class RegisterVerifyView(PublicView):
    """Step 2: check the code, then create the organization and its admin and sign them in."""

    def post(self, request):
        serializer = OTPVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge = otp.verify(serializer.validated_data["challenge_id"], serializer.validated_data["otp"], SIGNUP)
        user = services.create_organization_account(challenge.payload)
        return session_response(user, status_code=status.HTTP_201_CREATED)


class RegisterResendView(PublicView):
    def post(self, request):
        serializer = ChallengeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge, code = otp.resend(serializer.validated_data["challenge_id"], SIGNUP)
        send_otp_email(challenge.email, code, purpose=SIGNUP)
        return challenge_response(challenge, email=challenge.email)


# --- Login with multi-factor authentication -----------------------------------------------------------------------


class LoginView(PublicView):
    """Step 1: check email + password, then email a one-time code. No tokens are issued yet."""

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.user

        challenge, code = otp.issue(LOGIN, user.email, user=user)
        try:
            send_otp_email(user.email, code, purpose=LOGIN)
        except EmailDeliveryError:
            challenge.delete()
            raise
        return challenge_response(challenge, email=otp.mask_email(user.email))


class LoginVerifyView(PublicView):
    """Step 2: check the code and issue the session tokens."""

    def post(self, request):
        serializer = OTPVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge = otp.verify(serializer.validated_data["challenge_id"], serializer.validated_data["otp"], LOGIN)

        user = challenge.user
        membership = getattr(user, "membership", None)
        if not user.is_active or membership is None or not membership.organization.is_active:
            raise ValidationError("Your account is not linked to an active organization.")
        return session_response(user)


class LoginResendView(PublicView):
    def post(self, request):
        serializer = ChallengeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge, code = otp.resend(serializer.validated_data["challenge_id"], LOGIN)
        send_otp_email(challenge.email, code, purpose=LOGIN)
        return challenge_response(challenge, email=otp.mask_email(challenge.email))


# --- Signed-in user -----------------------------------------------------------------------------------------------


class MeView(APIView):
    permission_classes = [HasOrganization]
    # Reachable while a temporary password is still in place, so the client can show the "set a password" screen.
    allow_password_change = True

    def get(self, request):
        return Response(me_payload(request.user))


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.must_change_password = False
        request.user.save(update_fields=["password", "must_change_password"])
        return Response({"detail": "Password updated."})
