from unittest.mock import patch
from django.utils.timezone import now
from django.test import override_settings
from . import test_billing
from .models import Job, Asset, User
from .billing_models import VideoBoost


@override_settings(DEV=True, SANDBOX=False)
@patch.dict("os.environ", VJ_BILLING_TEST="1", VJ_STRIPE_KEY="sk_test_fixture",
            VJ_STRIPE_HOOK="whsec_fixture", VJ_CHECKOUT_ORIGIN="https://example.invalid",
            VJ_BOOST_PRICE="price_fixture", VJ_BOOST_HOURS="24", VJ_SPONSOR_INTERVAL="3")
class VideoBoosts(test_billing.TestCase):
    setUp = test_billing.BillingTests.setUp
    event = test_billing.BillingTests.event

    @patch("jobs.billing_gateway.StripeGateway.request")
    def test_paid_label_relevance_and_spacing(self, request):
        candidate = User.objects.get(username="0")
        candidate.profile.profession = "Cook"
        candidate.profile.city = "Berlin"
        candidate.profile.save()
        self.c.force_authenticate(candidate)
        asset = Asset.objects.create(owner=User.objects.get(username="1"), kind="job",
                                     state="ready", approved=True)
        path = f"/api/boosts/?company={self.co.pk}"
        def labels():
            return [i for i,j in enumerate(self.c.get("/api/jobs/?sponsor_labels=1").data)
                    if j["sponsored"]]
        for i in range(6):
            job = Job.objects.create(company=self.co, city="Berlin", title=f"Cook {i}")
            if i in (2,5):
                continue
            data = {"consent":True,"job":job.id}
            self.assertEqual(self.e.post(path,data,format="json").status_code,404)
            job.videos.add(asset)
            self.assertEqual(self.other.post(path,data,format="json").status_code,404)
            request.return_value = {"id":f"cs_test_{i}", "livemode":False,
                                    "url":"https://checkout.stripe.com/test"}
            self.assertEqual(self.e.post(path,data,format="json").status_code,200)
        self.assertEqual(labels(), [])
        for i, order in enumerate(VideoBoost.objects.all()):
            obj = {"metadata":{"boost":str(order.pk)}, "mode":"payment","payment_status":"paid",
                   "id":"cs_test_other","payment_intent":f"pi_{i}", "amount_total":10}
            kind = "checkout.session.completed"
            self.assertEqual(self.event(obj, kind=kind),400)
            obj["id"]=order.session
            self.assertEqual(self.event(obj,kind=kind,secret=b"wrong"),400)
            for _ in range(2):
                self.assertEqual(self.event(obj,kind=kind,key=f"evt_{i}"),204)
        self.assertEqual(labels(), [0,3])
        order = VideoBoost.objects.filter(payment__isnull=False).first()
        self.assertEqual(self.event({"payment_intent":order.payment, "refunded":True}, kind="charge.refunded"), 204)
        order.refresh_from_db()
        self.assertTrue(order.paused)
        self.assertLessEqual(order.expires, now())
        replay = {"metadata":{"boost":str(order.pk)}, "mode":"payment","payment_status":"paid",
                  "id":order.session,"payment_intent":order.payment,"amount_total":10}
        self.assertEqual(self.event(replay, kind="checkout.session.completed"), 204)
        order.refresh_from_db()
        self.assertTrue(order.paused)
        candidate.profile.profession="Accountant"
        self.assertEqual(labels(), [])
        candidate.profile.profession="Cook"
        VideoBoost.objects.update(paused=True)
        self.assertEqual(labels(), [])
        VideoBoost.objects.update(paused=False, expires=now())
        self.assertEqual(labels(), [])
