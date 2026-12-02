
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.authentication import TokenAuthentication, SessionAuthentication
from rest_framework.permissions import IsAuthenticated
from .serializers import CompanyRegistrationSerializer,CurrentUserSerializer
from .permissions import IsCompanyOwnerOrAdmin, IsSuperUser
from .serializers import UserCreateSerializer,ChangePasswordSerializer
from django.contrib.auth import update_session_auth_hash
from rest_framework.authtoken.models import Token
from rest_framework.response import Response#
from rest_framework import status

class CompanyRegistrationView(generics.CreateAPIView):
    """
    POST /accounts/register/

    Creates a new Company and its first user (assigned the OWNER role).

    Restricted to Django superusers (platform admins) only.
    Authenticate with a superuser token: Authorization: Token <token>
    """
    serializer_class = CompanyRegistrationSerializer

    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]

    permission_classes = [
        IsAuthenticated,
        IsSuperUser,
    ]

class UserCreateView(generics.CreateAPIView):
    serializer_class = UserCreateSerializer

    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]

    permission_classes = [
        IsAuthenticated,
        IsCompanyOwnerOrAdmin,
    ]


class CurrentUserView(generics.RetrieveAPIView):
    serializer_class = CurrentUserSerializer

    authentication_classes = [
        TokenAuthentication,
        SessionAuthentication,
    ]

    permission_classes = [
        IsAuthenticated,
    ]

    def get_object(self):
        return self.request.user

class ChangePasswordView(generics.GenericAPIView):

    serializer_class = ChangePasswordSerializer
    authentication_classes = [TokenAuthentication, SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = serializer.save()

        # Preserve the current session if SessionAuthentication is used
        update_session_auth_hash(request, user)

        # Invalidate existing API tokens
        Token.objects.filter(user=user).delete()

        return Response(
            {"message": "Password changed successfully. Please log in again."},
            status=status.HTTP_200_OK
        )