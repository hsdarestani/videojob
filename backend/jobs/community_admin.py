"""Staff may moderate submissions without changing candidate or host content."""
from django.contrib import admin
from .models import Programme, Review, Audit


@admin.register(Programme, Review)
class CommunityModeration(admin.ModelAdmin):
    list_display = ("id", "created", "published")
    list_filter = ("published",)
    actions = None

    def get_readonly_fields(self, request, obj=None):
        return [f.name for f in self.model._meta.fields if f.name != "published"]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        obj.save(update_fields=["published"])
        Audit.objects.create(
            actor=request.user,
            action=obj._meta.model_name + (".publish" if obj.published else ".hide"),
            reference=str(obj.pk),
        )
