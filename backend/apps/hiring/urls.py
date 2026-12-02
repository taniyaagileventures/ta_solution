from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import JobRequestFormView, JobRequestViewSet

router = DefaultRouter()
router.register("job-requests", JobRequestViewSet, basename="job-request")

urlpatterns = [
    path("job-request-form/", JobRequestFormView.as_view()),
    path("", include(router.urls)),
]
