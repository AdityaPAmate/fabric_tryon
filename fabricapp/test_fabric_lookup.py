"""Published table facts, conservative row selection and measured compatibility."""
from decimal import Decimal

from django.test import SimpleTestCase
from rest_framework.test import APIClient


class FabricLookupTests(SimpleTestCase):
    def request(self, **overrides):
        data = dict(method="lookup", garment_type="shirt", height_cm=175)
        data.update(overrides)
        response = APIClient().post('/api/estimate-fabric/', data, format='json')
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def test_defaults_are_explicit_and_never_a_personal_quote(self):
        result = self.request()
        self.assertEqual(result['status'], 'reference_only')
        self.assertIsNone(result['estimated_fabric'])
        self.assertEqual(result['fabric_width_cm'], 150)
        self.assertEqual(result['width_source'], 'assumed')
        self.assertEqual(result['reference_fabric'], {'published_metres':2.1,'planning_metres':2.5})
        self.assertIsNone(result['reference_size'])
        self.assertIn('Thread Theory', result['source']['title'])

    def test_all_four_published_records(self):
        for group, width, expected in (('average',115,2.9),('average',150,2.1),
                                       ('larger',115,2.9),('larger',150,2.3)):
            with self.subTest(group=group,width=width):
                result = self.request(body_group=group, fabric_width_cm=width)
                self.assertEqual(result['reference_fabric']['published_metres'],expected)
                self.assertEqual(result['chart_width_cm'],width)
                self.assertEqual(result['width_source'],'provided')
                self.assertGreaterEqual(Decimal(str(result['reference_fabric']['planning_metres'])),
                                        Decimal(str(expected))+Decimal('.25'))

    def test_intermediate_width_uses_narrower_row_not_ratio(self):
        for width in (115,120,140,149.9):
            result=self.request(fabric_width_cm=width)
            self.assertEqual(result['chart_width_cm'],115)
            self.assertEqual(result['reference_fabric']['published_metres'],2.9)
        result=self.request(fabric_width_inches=58)
        self.assertAlmostEqual(result['fabric_width_cm'],147.32)
        self.assertEqual(result['chart_width_cm'],115)
        self.assertEqual(self.request(fabric_width_inches=60)['chart_width_cm'],150)

    def test_too_narrow_cloth_has_no_extrapolated_quantity(self):
        result=self.request(fabric_width_inches=44)
        self.assertEqual(result['status'],'needs_tailor_review')
        self.assertIsNone(result['reference_fabric'])
        self.assertIsNone(result['estimated_fabric'])

    def test_chest_is_checked_against_named_size_and_height(self):
        result=self.request(chest_inches=40)
        self.assertEqual(result['reference_size'],'M')
        self.assertEqual(result['status'],'reference_only')
        for data in ({'chest_inches':28},{'chest_inches':60},{'chest_inches':40,'height_cm':180},
                     {'height_cm':200},{'body_group':'larger','height_cm':190}):
            result=self.request(**data)
            self.assertEqual(result['status'],'needs_tailor_review')
            self.assertIsNone(result['reference_fabric'])

    def test_other_garments_and_matching_fabric_have_no_shirt_fallback(self):
        for data in ({'garment_type':'kurta'},{'garment_type':'pant'},
                     {'garment_type':'kurti_pant'},{'fabric_pattern':'patterned'}):
            result=self.request(**data)
            self.assertEqual(result['status'],'needs_tailor_review')
            self.assertIsNone(result['reference_fabric'])

    def test_lookup_has_no_predicted_measurements_or_generated_media(self):
        result=self.request(chest_inches=None)
        self.assertNotIn('chest_source',result)
        self.assertNotIn('image',result)
        self.assertNotIn('video',result)
        self.assertNotIn('job_id',result)
        self.assertNotIn('source_formula_metres',result['calculation'])

    def test_bad_or_ambiguous_mode_inputs_are_rejected(self):
        for data in ({'fabric_width_cm':150,'fabric_width_inches':60},
                     {'lookup_profile':'unknown'},{'body_group':'slim'},
                     {'fabric_width_cm':'NaN'},{'fabric_width_cm':True},
                     {'body_type':'regular'},{'garment_length_cm':80},
                     {'garment_style':'plain'},{'sleeve':'full'}):
            payload=dict(method='lookup',garment_type='shirt',height_cm=175,**data)
            response=APIClient().post('/api/estimate-fabric/',payload,format='json')
            self.assertEqual(response.status_code,400,response.data)

    def test_old_measured_request_remains_the_default(self):
        data=dict(garment_type='shirt',height_cm=175,chest_inches=40,fabric_width_inches=44,
                  garment_length_cm=80,sleeve_length_cm=60,fabric_pattern='plain',pre_shrunk=True)
        response=APIClient().post('/api/estimate-fabric/',data,format='json')
        self.assertEqual(response.status_code,200,response.data)
        self.assertEqual(response.data['status'],'estimated')
        self.assertEqual(response.data['estimated_fabric']['recommended_metres'],2.75)
