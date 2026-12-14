from pathlib import Path

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent


import os

env = os.environ
DEV = env.get("VJ_LOCAL") == "1"
SECRET_KEY = env.get("DJANGO_SECRET_KEY") or ("development-only" if DEV else "")
DEBUG = False
ALLOWED_HOSTS = env.get("ALLOWED_HOSTS", "127.0.0.1,localhost,testserver").split(",")
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = not DEV
SESSION_COOKIE_SAMESITE = "Strict"
SESSION_COOKIE_AGE = 86400
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "config.api_errors.api_errors",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"


DATABASES = {
    "default": (
        {
            "ENGINE": "django.db.backends.postgresql",
            **{
                k: env.get("PG" + v, "")
                for k, v in dict(
                    NAME="DATABASE",
                    HOST="HOST",
                    USER="USER",
                    PORT="PORT",
                    PASSWORD="PASSWORD",
                ).items()
            },
        }
        if env.get("PGHOST")
        else {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "dev.sqlite3"}
    )
}
if not DEV and not env.get("PGHOST"):
    raise RuntimeError("PostgreSQL required")
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]


# Internationalization
# https://docs.djangoproject.com/en/5.2/topics/i18n/

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

USE_I18N = True

USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/5.2/howto/static-files/

STATIC_URL = "static/"

# Default primary key field type
# https://docs.djangoproject.com/en/5.2/ref/settings/#default-auto-field

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
INSTALLED_APPS += ["rest_framework", "drf_spectacular", "jobs", "channels"]
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_ROOT = BASE_DIR / ".private"
ASGI_APPLICATION = "config.asgi.application"
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "jobs.auth.DeviceAuth",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {"anon": "30/min", "user": "300/min"},
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
}
SPECTACULAR_SETTINGS = {
    "TITLE": "VideoJob",
    "VERSION": "0.1",
    "SERVE_PERMISSIONS": ["rest_framework.permissions.IsAdminUser"],
}
REDIS = env.get("REDIS_URL")
CELERY_BROKER_URL = REDIS or "memory://"
CELERY_TASK_ALWAYS_EAGER = not REDIS and DEV
CELERY_TASK_IGNORE_RESULT = True
CELERY_WORKER_PREFETCH_MULTIPLIER = 1
if env.get("VJ_EXPO_PUSH_ACCESS"):
    CELERY_BEAT_SCHEDULE = {
        "interview-push": {
            "task": "jobs.push.dispatch_interview_push",
            "schedule": 60,
            "options": {"expires": 55},
        },
    }
CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
if REDIS:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.core.RedisChannelLayer",
            "CONFIG": {"hosts": [REDIS]},
        }
    }
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS,
        }
    }
if not DEV and not REDIS:
    raise RuntimeError("Redis required")
FILE_UPLOAD_MAX_MEMORY_SIZE = 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = 3 * 1024 * 1024
if DEV:
    CSRF_TRUSTED_ORIGINS = ["http://127.0.0.1:3000", "http://localhost:3000"]
SANDBOX = env.get("VJ_SANDBOX") == "1"
if SANDBOX:
    SESSION_COOKIE_AGE = 7200
    REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]["anon"] = "120/min"
SPECTACULAR_SETTINGS["PREPROCESSING_HOOKS"] = ["jobs.schema.canonical"]
SPECTACULAR_SETTINGS["ENUM_NAME_OVERRIDES"] = {"CountryEnum": ["DE", "AT", "CH"]}

# Controlled delivery uses an explicit recipient list. Public enrollment also
# requires the official origin and an approved, versioned set of legal terms.
IDENTITY_ORIGIN = env.get("VJ_IDENTITY_ORIGIN", "").rstrip("/")
PUBLIC_ENROLLMENT = env.get("VJ_PUBLIC_ENROLLMENT") == "1"
ENROLLMENT_POLICY_VERSION = env.get("VJ_ENROLLMENT_POLICY_VERSION", "1.0")
LEGAL_APPROVED_VERSION = env.get("VJ_LEGAL_APPROVED_VERSION", "")
ENROLLMENT_PRIVACY_URL = env.get("VJ_ENROLLMENT_PRIVACY_URL", "https://videojob.smarbiz.sbs/privacy")
ENROLLMENT_TERMS_URL = env.get("VJ_ENROLLMENT_TERMS_URL", "https://videojob.smarbiz.sbs/terms")
IDENTITY_RECIPIENTS = frozenset(
    value.strip().lower()
    for value in env.get("VJ_IDENTITY_RECIPIENTS", "").split(",")
    if value.strip()
)
PASSWORD_RESET_TIMEOUT = 1800
EMAIL_HOST = env.get("VJ_EMAIL_HOST", "")
EMAIL_PORT = int(env.get("VJ_EMAIL_PORT", "587"))
EMAIL_USE_SSL = env.get("VJ_EMAIL_SECURITY") == "ssl"
EMAIL_USE_TLS = not EMAIL_USE_SSL
EMAIL_HOST_USER = env.get("VJ_EMAIL_USER", "")
EMAIL_HOST_PASSWORD = env.get("VJ_EMAIL_PASSWORD", "")
EMAIL_SENDER_VERIFIED = env.get("VJ_SENDER_VERIFIED") == "1"
EMAIL_TIMEOUT = 8
DEFAULT_FROM_EMAIL = env.get("VJ_EMAIL_FROM", "videojob@example.invalid")
SPECTACULAR_SETTINGS["ENUM_NAME_OVERRIDES"].update(
    {
        "EnrollmentPurposeEnum": ["verify", "reset"],
        "InterfaceLanguageEnum": ["de", "en"],
    }
)

# Local synthetic provider only. Never accept test proofs on the shared sandbox.
IDENTITY_FIXTURE_KEY = env.get("VJ_IDENTITY_FIXTURE_KEY", "")
PRODUCTION_FIXTURE = env.get("VJ_PRODUCTION_FIXTURE") == "1"
