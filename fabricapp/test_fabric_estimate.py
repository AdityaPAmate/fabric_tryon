"""Published arithmetic, upward purchasing and fail-closed scope; no paid calls."""
from decimal import Decimal
from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.test import APIClient

from fabricapp.fabric_estimate.serializers import FabricEstimateSerializer
from fabricapp.fabric_estimate.service import estimate_fabric


class FabricEstimateTests(SimpleTestCase):
    def data(self, **overrides):
        data = dict(height_cm=175, chest_inches=40, body_type="regular",
                    fabric_width_inches=44, garment_type="shirt",
                    garment_length_cm=80, sleeve_length_cm=60,
                    fabric_pattern="plain", pre_shrunk=True)
        data.update(overrides)
        return data

    def result(self, **overrides):
        serializer = FabricEstimateSerializer(data=self.data(**overrides))
        self.assertTrue(serializer.is_valid(), serializer.errors)
        return estimate_fabric(serializer.validated_data)

    def test_route_has_no_generation_or_database_work(self):
        with patch('fabricapp.ai.main.generate_tryon_image') as generate:
            response = APIClient().post('/api/estimate-fabric/', self.data(), format='json')
        self.assertEqual(response.status_code, 200, response.data)
        generate.assert_not_called()
        self.assertEqual(response.data['status'], 'estimated')
        self.assertNotIn('job_id', response.data)

    def test_source_shirt_example_uses_exact_inches_not_book_round_down(self):
        result = self.result(garment_length_cm=29*2.54, sleeve_length_cm=24*2.54, chest_inches=36)
        # The printed operands sum to 86 inches, despite the book saying 84.
        self.assertEqual(result['calculation']['source_formula_metres'], 2.1844)
        self.assertGreater(result['estimated_fabric']['recommended_metres'], 2.1844)
        self.assertEqual(result['source']['printed_page'], 88)
        self.assertIn('scert.kerala.gov.in', result['source']['url'])

    def test_source_kurta_example_uses_exact_97_inches(self):
        result = self.result(garment_type='kurta', garment_style='plain', chest_inches=36,
                             garment_length_cm=35*2.54, sleeve_length_cm=23*2.54)
        self.assertEqual(result['calculation']['source_formula_metres'], 2.4638)
        self.assertEqual(result['estimated_fabric']['recommended_metres'], 2.75)
        self.assertEqual(result['source']['printed_page'], 94)

    def test_kurta_route_defaults_to_plain_and_requests_actual_missing_measurements(self):
        data = self.data(garment_type='kurta', garment_length_cm=88.9,
                         sleeve_length_cm=58.42, chest_inches=36)
        response = APIClient().post('/api/estimate-fabric/', data, format='json')
        self.assertEqual(response.status_code,200)
        self.assertEqual(response.data['estimated_fabric']['recommended_metres'],2.75)
        self.assertEqual(response.data['source']['printed_page'],94)
        data.pop('garment_length_cm')
        response = APIClient().post('/api/estimate-fabric/', data, format='json')
        self.assertIsNone(response.data['estimated_fabric'])
        self.assertIn('actual chest circumference',response.data['message'])
        self.assertIn('garment_length_cm',response.data['missing_fields'])
        data['garment_style']='pathani'
        response = APIClient().post('/api/estimate-fabric/', data, format='json')
        self.assertEqual(response.data['status'],'needs_tailor_review')
        self.assertIn('Pathani',response.data['message'])
        self.assertNotIn('Trousers',response.data['message'])

    def test_missing_values_never_generate_inferred_numbers(self):
        for field in ('chest_inches', 'garment_length_cm', 'sleeve_length_cm'):
            data = self.data(); data.pop(field)
            response = APIClient().post('/api/estimate-fabric/', data, format='json')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.data['status'], 'needs_measurements')
            self.assertIsNone(response.data['estimated_fabric'])
            self.assertIn(field, response.data['missing_fields'])
            result = self.result(**{field: None})
            self.assertEqual(response.data, result)

    def test_height_is_not_used_to_predict_chest_or_length(self):
        self.assertEqual(self.result(height_cm=160), self.result(height_cm=200))
        self.assertEqual(self.result(chest_inches=None)['estimated_fabric'], None)

    def test_no_discount_for_wider_fabric(self):
        quantities = [self.result(fabric_width_inches=width)['estimated_fabric'] for width in (36,44,58,60)]
        self.assertTrue(all(value == quantities[0] for value in quantities))

    def test_purchase_policy_is_separate_and_always_rounds_up(self):
        for length in (70, 75.42, 80, 83.9999, 100):
            for sleeve in (25, 50.01, 60, 70):
                result = self.result(garment_length_cm=length, sleeve_length_cm=sleeve)
                base = Decimal(str(result['calculation']['source_formula_metres']))
                purchase = Decimal(str(result['estimated_fabric']['recommended_metres']))
                self.assertGreaterEqual(purchase, base + Decimal('0.25'))
                self.assertEqual(purchase % Decimal('0.25'), 0)
                self.assertNotIn('min_metres', result['estimated_fabric'])

    def test_unknown_fabric_shrinkage_and_matching_require_review(self):
        for overrides in ({'fabric_pattern':'unspecified'}, {'fabric_pattern':'patterned'}, {'pre_shrunk':False}):
            result = self.result(**overrides)
            self.assertIsNone(result['estimated_fabric'])
            self.assertIn(result['status'], ('needs_fabric_details','needs_tailor_review'))

    def test_unverified_cuts_and_profiles_have_no_numeric_fallback(self):
        for overrides in ({'garment_type':'pant'}, {'garment_type':'kurti_pant'},
                          {'garment_type':'kurta','garment_style':'pathani'},
                          {'body_type':'small_tummy'}, {'body_type':'heavy_tummy'},
                          {'body_type':'heavy_build'}, {'body_type':'broad_shoulders'},
                          {'body_type':'regular','broad_shoulders':True}):
            result = self.result(**overrides)
            self.assertEqual(result['status'], 'needs_tailor_review')
            self.assertIsNone(result['estimated_fabric'])
        self.assertEqual(self.result(body_type='trim'), self.result(body_type='regular'))
        self.assertEqual(self.result(body_type='plus'), self.result(body_type='heavy_build'))

    def test_source_width_must_fit_and_larger_width_does_not_override_it(self):
        for width in (36,60):
            result = self.result(garment_type='kurta', chest_inches=60, fabric_width_inches=width)
            self.assertEqual(result['status'], 'needs_tailor_review')
            self.assertIsNone(result['estimated_fabric'])

    def test_measurements_and_optional_inputs_are_validated(self):
        for field, values in {
            'height_cm':[True,'NaN','Infinity',0,139,211,None],
            'chest_inches':[True,'NaN',0,27,61,''],
            'fabric_width_inches':[True,'Infinity',0,35,61,None],
            'garment_length_cm':[True,'NaN',0,19,161],
            'sleeve_length_cm':[True,'Infinity',0,9,101],
            'fabric_pattern':['cotton','',None],
        }.items():
            for value in values:
                serializer = FabricEstimateSerializer(data=self.data(**{field:value}))
                self.assertFalse(serializer.is_valid(), (field,value))
        serializer = FabricEstimateSerializer(data=self.data(garment_length_cm=150,height_cm=140))
        self.assertFalse(serializer.is_valid())

    def test_bad_requests_remain_400(self):
        for data in ([],[1],[{}],'hello',175,self.data(height_inches=70),self.data(garment_type='saree')):
            response = APIClient().post('/api/estimate-fabric/', data, format='json')
            self.assertEqual(response.status_code,400,response.content)
