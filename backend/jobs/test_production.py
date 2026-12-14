from django.test import TestCase, override_settings, Client
from . import test_hiring
from .models import Asset, ProductionRequest, User, Membership


@override_settings(DEV=True, SANDBOX=False, PRODUCTION_FIXTURE=True)
class ProductionTests(TestCase):
    setUp = test_hiring.HiringTests.setUp
    user = test_hiring.HiringTests.user
    application = test_hiring.HiringTests.application
    api = test_hiring.HiringTests.api

    def test_delivery(self):
        path = f"/api/production/{self.org.pk}/"
        payload = {"action":"create","brief":"Test storyboard"}
        self.assertEqual(self.e.post(path, payload).status_code, 200)
        self.assertEqual(self.e.post(path, payload).status_code, 403)
        order = ProductionRequest.objects.get()
        staff = User.objects.create_superuser("operator")
        client = Client()
        client.force_login(staff)
        admin = f"/admin/jobs/productionrequest/{order.pk}/change/"
        self.assertEqual(client.post(admin, {"quote":"Test scope"}).status_code,302)
        video = Asset.objects.create(owner=staff, approved=True, state="ready", kind="job")
        delivery = {"delivery":str(video.pk)}
        self.assertEqual(client.post(admin, delivery).status_code,200)
        data = {"action":"accept","id":order.pk,"quote":"changed","consent":True}
        self.assertEqual(self.e.post(path, data, format="json").status_code,403)
        data["quote"]="Test scope"
        self.assertEqual(self.e.post(path, data, format="json").status_code,200)
        self.assertEqual(self.e.post(path, data, format="json").status_code,403)
        self.assertEqual(client.post(admin, delivery).status_code,302)
        video.refresh_from_db()
        self.assertEqual(video.owner,self.owner)
        self.assertFalse(video.approved)
        self.assertTrue(self.e.get(path).data["orders"][0]["delivered"])

    def test_isolation(self):
        path = f"/api/production/{self.org.pk}/"
        other, outsider = self.user("outside", False)
        self.assertEqual(outsider.get(path).status_code,404)
        self.assertEqual(self.c.get(path).status_code,403)
        with self.settings(SANDBOX=True):
            self.assertEqual(self.e.get(path).status_code,403)
        self.e.post(path, {"action":"create","brief":"Private"})
        order = ProductionRequest.objects.get()
        Membership.objects.create(company=self.org,user=other,owner=True)
        cmd = {"action":"cancel","id":order.pk}
        self.assertEqual(outsider.post(path, cmd).status_code,404)
        self.assertTrue(self.e.post(path, cmd).data["orders"][0]["cancelled"])

    def test_owner_can_read_runtime_capability_before_opening_orders(self):
        path = f"/api/production/{self.org.pk}/?availability=1"
        capability = self.e.get(path)
        self.assertEqual(capability.data, {"available": True, "fixture": True})
        self.assertEqual(capability.headers["Cache-Control"], "private, no-store")
        _, outsider = self.user("other-business", False)
        self.assertEqual(outsider.get(path).status_code, 404)
        with self.settings(PRODUCTION_FIXTURE=False):
            self.assertFalse(self.e.get(path).data["available"])
