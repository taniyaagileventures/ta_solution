from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import EmployeeViewSet, OrganizationView, RoleListView

router = DefaultRouter()
router.register("employees", EmployeeViewSet, basename="employee")

urlpatterns = [
    path("organization/", OrganizationView.as_view()),
    path("roles/", RoleListView.as_view()),
    path("", include(router.urls)),
]
