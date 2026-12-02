"""Estimator contract and isolation tests; no generation or paid API calls."""
from itertools import product
from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.test import APIClient

from fabricapp.fabric_estimate.profiles import BODY_PROFILES, SUPPORTED_GARMENTS
from fabricapp.fabric_estimate.serializers import FabricEstimateSerializer
from fabricapp.fabric_estimate.service import estimate_fabric


class FabricEstimateTests(SimpleTestCase):
    def data(self, **overrides):
        return dict(height_cm=175, chest_inches=40, body_type="regular",
                    fabric_width_inches=44, garment_type="shirt", **overrides)

    def result(self, **overrides):
        values = self.data()
        values.update(overrides)
        serializer = FabricEstimateSerializer(data=values)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        return estimate_fabric(serializer.validated_data)

    def test_independent_endpoint_without_image_credentials_or_database(self):
        with patch('fabricapp.ai.main.generate_tryon_image') as generate:
            response = APIClient().post('/api/estimate-fabric/', self.data(), format='json')
        self.assertEqual(response.status_code, 200, response.data)
        generate.assert_not_called()
        self.assertEqual(response.data['estimate_type'], 'rough')
        self.assertNotIn('job_id', response.data)
        self.assertEqual(response.data['chest_source'], 'provided')

    def test_missing_or_null_chest_uses_disclosed_wider_estimate(self):
        data = self.data()
        data.pop('chest_inches')
        serializer = FabricEstimateSerializer(data=data)
        self.assertTrue(serializer.is_valid())
        absent = estimate_fabric(serializer.validated_data)
        self.assertEqual(absent, self.result(chest_inches=None))
        self.assertEqual(absent['chest_source'], 'estimated')
        self.assertTrue(any('Chest was estimated' in note for note in absent['assumptions']))
        measured = self.result()
        span = lambda result: result['estimated_fabric']['max_metres'] - result['estimated_fabric']['min_metres']
        self.assertGreater(span(absent), span(measured))

    def test_finite_numeric_units_are_enforced(self):
        for field, values in {
            'height_cm': [True, 'NaN', 'Infinity', 0, 139, 211, None],
            'chest_inches': [True, 'NaN', 'Infinity', 0, 27, 61, ''],
            'fabric_width_inches': [True, 'NaN', 0, 35, 61, None],
        }.items():
            for value in values:
                with self.subTest(field=field, value=value):
                    data = self.data(); data[field] = value
                    serializer = FabricEstimateSerializer(data=data)
                    self.assertFalse(serializer.is_valid())
                    self.assertIn(field, serializer.errors)

    def test_unknown_and_unsupported_parameters_do_not_silently_fallback(self):
        for overrides in ({'height_inches': 70}, {'garment_type': 'saree'},
                          {'garment_type': 'blazer'}, {'body_type': 'random'},
                          {'garment_type': 'kurta', 'garment_style': 'sherwani'},
                          {'garment_style': 'plain'}, {'garment_type': 'pant', 'sleeve': 'full'}):
            data = self.data(); data.update(overrides)
            response = APIClient().post('/api/estimate-fabric/', data, format='json')
            self.assertEqual(response.status_code, 400, response.data)
            self.assertIn('message', response.data)

    def test_malformed_non_object_input_returns_400(self):
        for value in ([], [1], [{'height_cm': 175}], 'hello', 175):
            response = APIClient().post('/api/estimate-fabric/', value, format='json')
            self.assertEqual(response.status_code, 400, response.content)

    def test_width_and_garment_rules_affect_quantity(self):
        self.assertGreater(self.result()['estimated_fabric']['max_metres'],
                           self.result(fabric_width_inches=58)['estimated_fabric']['max_metres'])
        self.assertGreater(self.result(garment_type='kurta')['estimated_fabric']['min_metres'],
                           self.result()['estimated_fabric']['min_metres'])
        self.assertGreaterEqual(self.result(garment_type='kurta', garment_style='pathani')['estimated_fabric']['max_metres'],
                                self.result(garment_type='kurta', garment_style='plain')['estimated_fabric']['max_metres'])
        self.assertLessEqual(self.result(sleeve='half')['estimated_fabric']['max_metres'],
                             self.result(sleeve='full')['estimated_fabric']['max_metres'])

    def test_profiles_are_deterministic_positive_and_round_up(self):
        for garment, body, chest in product(SUPPORTED_GARMENTS, BODY_PROFILES, (None, 40)):
            result = self.result(garment_type=garment, body_type=body, chest_inches=chest, fabric_width_inches=60)
            self.assertEqual(result, self.result(garment_type=garment, body_type=body, chest_inches=chest, fabric_width_inches=60))
            quantity = result['estimated_fabric']
            self.assertGreater(quantity['min_metres'], 0)
            self.assertGreaterEqual(quantity['max_metres'], quantity['min_metres'])
            for value in quantity.values():
                self.assertEqual(value * 4, int(value * 4))

    def test_same_fabric_set_has_explicit_component_totals(self):
        result = self.result(garment_type='kurti_pant')
        self.assertEqual([p['garment'] for p in result['components']], ['kurti', 'pant'])
        for key in ('min_metres', 'max_metres'):
            self.assertEqual(result['estimated_fabric'][key], sum(p[key] for p in result['components']))
        self.assertTrue(any('no dupatta' in note for note in result['assumptions']))

    def test_broad_shoulders_can_combine_with_a_tummy(self):
        base = self.result(body_type='heavy_tummy', fabric_width_inches=58)
        broad = self.result(body_type='heavy_tummy', broad_shoulders=True, fabric_width_inches=58)
        self.assertGreaterEqual(broad['estimated_fabric']['max_metres'], base['estimated_fabric']['max_metres'])
        self.assertEqual(self.result(body_type='trim'), self.result(body_type='regular'))
        self.assertEqual(self.result(body_type='plus'), self.result(body_type='heavy_build'))

    def test_oversized_pieces_return_useful_error_instead_of_fake_quantity(self):
        data = self.data(); data.update(chest_inches=60, fabric_width_inches=36, body_type='heavy_tummy')
        response = APIClient().post('/api/estimate-fabric/', data, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('too narrow', response.data['message'])
