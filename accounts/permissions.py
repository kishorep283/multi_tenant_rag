
from rest_framework.permissions import BasePermission
from rag.models import UserProfile


class IsSuperUser(BasePermission):
    """
    Allow access only to Django superusers (platform admins).
    Used to gate endpoints that create new tenants/companies.
    """

    message = "Only platform administrators can perform this action."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.is_superuser
        )


class IsCompanyOwnerOrAdmin(BasePermission):
    """
    Allow access only to authenticated users
    with OWNER or ADMIN roles.
    """

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if not hasattr(user, "profile"):
            return False

        return user.profile.role in [
            UserProfile.Role.OWNER,
            UserProfile.Role.ADMIN,
        ]

class CanManageCompanyDocuments(BasePermission):
    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if not hasattr(user, "profile"):
            return False

        return user.profile.role in [
            UserProfile.Role.OWNER,
            UserProfile.Role.ADMIN,
            UserProfile.Role.SUBADMIN,
        ]

class IsOwnerOrSubadmin(BasePermission):

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.is_superuser:
            return False

        try:
            role = user.profile.role
        except UserProfile.DoesNotExist:
            return False

        return role in [
            UserProfile.Role.OWNER,
            UserProfile.Role.SUBADMIN,
        ]