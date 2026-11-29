
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.authentication import TokenAuthentication, SessionAuthentication
from rest_framework.permissions import IsAuthenticated
from .serializers import CompanyRegistrationSerializer,CurrentUserSerializer
from .permissions import IsCompanyOwnerOrAdmin, IsSuperUser
from .serializers import UserCreateSerializer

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
