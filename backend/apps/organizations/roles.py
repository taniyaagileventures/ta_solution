"""Role catalog shown in the UI. Derived from the RBAC specification
(Organization Admin, TA, Interviewer) plus the general Employee member."""

from .models import Role

ROLE_CATALOG = [
    {
        "key": Role.ORG_ADMIN,
        "label": "Organization Admin",
        "scope": "Entire organization",
        "description": "Manages the organization, its employees and their roles.",
        "responsibilities": [
            "Add, update and deactivate employees",
            "Assign and change employee roles",
            "Manage organization settings",
        ],
    },
    {
        "key": Role.TA,
        "label": "Talent Acquisition",
        "scope": "Assigned jobs and candidates",
        "description": "Runs the recruitment process for the organization.",
        "responsibilities": [
            "Find and screen candidates",
            "Manage candidate profiles and application status",
            "Coordinate assessments and interviews",
        ],
    },
    {
        "key": Role.INTERVIEWER,
        "label": "Interviewer",
        "scope": "Assigned interviews only",
        "description": "Conducts candidate interviews and shares feedback.",
        "responsibilities": [
            "View assigned candidate profiles and interview details",
            "Conduct interviews",
            "Submit scorecards, ratings and feedback",
        ],
    },
    {
        "key": Role.EMPLOYEE,
        "label": "Employee",
        "scope": "Own profile and employee directory",
        "description": "A member of the organization.",
        "responsibilities": [
            "View the employee directory",
            "Maintain their own account",
        ],
    },
]
