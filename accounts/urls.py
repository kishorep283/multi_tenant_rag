from django.urls import path
from .views import CompanyRegistrationView,UserCreateView,CurrentUserView,ChangePasswordView
from rest_framework.authtoken.views import obtain_auth_token
urlpatterns = [
    path(
        "register/",
        CompanyRegistrationView.as_view(),
        name="company-register",
    ),
    path("login/", obtain_auth_token, name="login"),
    path("users/", UserCreateView.as_view(), name="user-create"),
    path("me/", CurrentUserView.as_view(), name="current-user"),
    path("change-password/",ChangePasswordView.as_view(),name="change-password"),
]