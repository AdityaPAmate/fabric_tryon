"""Shirt cutting-layout calculator and Kurta SCERT estimator tests; no paid calls."""
from decimal import Decimal
from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.test import APIClient

from fabricapp.fabric_estimate.pant import calculate_pant_fabric
from fabricapp.fabric_estimate.serializers import (
    FabricEstimateSerializer, PantFabricEstimateSerializer, ShirtFabricEstimateSerializer,
)
from fabricapp.fabric_estimate.service import estimate_fabric
from fabricapp.fabric_estimate.shirt import calculate_shirt_fabric


class ShirtFabricEstimateTests(SimpleTestCase):
    def shirt_data(self, **overrides):
        data = dict(
            garment_type="shirt",
            chest=100,
            stomach=95,
            shirt_len=74,
            sleeve_len=62,
            shoulder=46,
        )
        data.update(overrides)
        return data

    def test_shirt_route_has_no_generation_or_database_work(self):
        with patch('fabricapp.ai.main.generate_tryon_image') as generate:
            response = APIClient().post('/api/estimate-fabric/', self.shirt_data(), format='json')
        self.assertEqual(response.status_code, 200, response.data)
        generate.assert_not_called()
        self.assertEqual(response.data['status'], 'estimated')
        self.assertEqual(response.data['garment_type'], 'shirt')
        self.assertEqual(response.data['estimate_type'], 'shirt_cutting_layout')
        self.assertEqual(response.data['fabric_width_cm'], 150)
        self.assertEqual(response.data['safety_buffer'], 0.05)
        self.assertEqual(len(response.data['placed_parts']), 18)
        self.assertNotIn('job_id', response.data)

    def test_shirt_algorithm_matches_reference_widths_and_non_overlapping_parts(self):
        measurements = dict(chest=100, stomach=95, shirt_len=74, sleeve_len=62, shoulder=46)
        results = {w: calculate_shirt_fabric(**measurements, fabric_width=w) for w in (150, 112, 90)}
        # Narrower cloth cannot be shorter than wider cloth.
        self.assertLessEqual(results[150]['raw_length_cm'], results[112]['raw_length_cm'])
        self.assertLessEqual(results[112]['raw_length_cm'], results[90]['raw_length_cm'])
        for width, res in results.items():
            self.assertEqual(res['fabric_width_cm'], width)
            self.assertEqual(
                res['final_length_meters'],
                round((res['raw_length_cm'] * 1.05) / 100, 2),
            )
            cuttable = width - 4
            parts = res['placed_parts']
            self.assertEqual(len(parts), 18)
            for p in parts:
                self.assertGreaterEqual(p['x'], 0)
                self.assertGreaterEqual(p['y'], 0)
                self.assertLessEqual(p['x'] + p['w'], cuttable + 0.02)
                self.assertLessEqual(p['y'] + p['l'], res['raw_length_cm'] + 0.02)
            # Check no two placed parts overlap (beyond 0.01 rounding tolerance).
            for i, a in enumerate(parts):
                for b in parts[i + 1:]:
                    separated = (
                        a['x'] + a['w'] <= b['x'] + 0.02
                        or b['x'] + b['w'] <= a['x'] + 0.02
                        or a['y'] + a['l'] <= b['y'] + 0.02
                        or b['y'] + b['l'] <= a['y'] + 0.02
                    )
                    self.assertTrue(separated, (width, a, b))

    def test_shirt_custom_width_and_safety_buffer_via_api(self):
        response = APIClient().post(
            '/api/estimate-fabric/',
            self.shirt_data(fabric_width=112, safety_buffer=0.1),
            format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        expected = calculate_shirt_fabric(100, 95, 74, 62, 46, fabric_width=112, safety_buffer=0.1)
        self.assertEqual(response.data['raw_length_cm'], expected['raw_length_cm'])
        self.assertEqual(response.data['final_length_meters'], expected['final_length_meters'])
        self.assertEqual(response.data['placed_parts'], expected['placed_parts'])

    def test_shirt_too_narrow_fabric_width_returns_400_with_message(self):
        response = APIClient().post(
            '/api/estimate-fabric/',
            self.shirt_data(fabric_width=50),
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('Back', response.data['message'])

    def test_shirt_rejects_old_lookup_or_kurta_fields_and_invalid_values(self):
        for extra in (
            {'height_cm': 175},
            {'method': 'lookup'},
            {'lookup_profile': 'fairfield_shirt_v1'},
            {'body_group': 'average'},
            {'fabric_width_inches': 44},
            {'chest_inches': 40},
            {'pre_shrunk': True},
        ):
            payload = self.shirt_data(**extra)
            response = APIClient().post('/api/estimate-fabric/', payload, format='json')
            self.assertEqual(response.status_code, 400, extra)

        for field in ('chest', 'stomach', 'shirt_len', 'sleeve_len', 'shoulder'):
            payload = self.shirt_data()
            payload.pop(field)
            response = APIClient().post('/api/estimate-fabric/', payload, format='json')
            self.assertEqual(response.status_code, 400, field)

        for field, bad_values in {
            'chest': [True, 'NaN', 'Infinity', 10, 300, None],
            'stomach': [True, 'NaN', 10, 300, None],
            'shirt_len': [True, 'Infinity', 5, 200, None],
            'sleeve_len': [True, 'NaN', 2, 150, None],
            'shoulder': [True, 'Infinity', 5, 150, None],
            'fabric_width': [True, 'NaN', 10, 500, None],
            'safety_buffer': [True, 'Infinity', -0.1, 1.5, None],
        }.items():
            for val in bad_values:
                serializer = ShirtFabricEstimateSerializer(data=self.shirt_data(**{field: val}))
                self.assertFalse(serializer.is_valid(), (field, val))


class PantFabricEstimateTests(SimpleTestCase):
    def pant_data(self, **overrides):
        data = dict(
            garment_type="pant",
            waist=86,
            hip=102,
            pant_len=102,
        )
        data.update(overrides)
        return data

    def test_pant_route_has_no_generation_or_database_work(self):
        with patch('fabricapp.ai.main.generate_tryon_image') as generate:
            response = APIClient().post('/api/estimate-fabric/', self.pant_data(), format='json')
        self.assertEqual(response.status_code, 200, response.data)
        generate.assert_not_called()
        self.assertEqual(response.data['status'], 'estimated')
        self.assertEqual(response.data['garment_type'], 'pant')
        self.assertEqual(response.data['estimate_type'], 'pant_cutting_layout')
        self.assertEqual(response.data['fabric_width_cm'], 150)
        self.assertEqual(response.data['safety_buffer'], 0.05)
        self.assertEqual(len(response.data['placed_parts']), 14)
        self.assertNotIn('job_id', response.data)

    def test_pant_algorithm_matches_widths_and_non_overlapping_parts(self):
        measurements = dict(waist=86, hip=102, pant_len=102)
        results = {w: calculate_pant_fabric(**measurements, fabric_width=w) for w in (150, 112, 90)}
        self.assertLessEqual(results[150]['raw_length_cm'], results[90]['raw_length_cm'])
        for width, res in results.items():
            self.assertEqual(res['fabric_width_cm'], width)
            self.assertEqual(
                res['final_length_meters'],
                round((res['raw_length_cm'] * 1.05) / 100, 2),
            )
            cuttable = width - 4
            parts = res['placed_parts']
            self.assertEqual(len(parts), 14)
            for p in parts:
                self.assertGreaterEqual(p['x'], 0)
                self.assertGreaterEqual(p['y'], 0)
                self.assertLessEqual(p['x'] + p['w'], cuttable + 0.02)
                self.assertLessEqual(p['y'] + p['l'], res['raw_length_cm'] + 0.02)
            for i, a in enumerate(parts):
                for b in parts[i + 1:]:
                    separated = (
                        a['x'] + a['w'] <= b['x'] + 0.02
                        or b['x'] + b['w'] <= a['x'] + 0.02
                        or a['y'] + a['l'] <= b['y'] + 0.02
                        or b['y'] + b['l'] <= a['y'] + 0.02
                    )
                    self.assertTrue(separated, (width, a, b))

    def test_pant_custom_width_and_safety_buffer_via_api(self):
        response = APIClient().post(
            '/api/estimate-fabric/',
            self.pant_data(fabric_width=90, safety_buffer=0.1),
            format='json',
        )
        self.assertEqual(response.status_code, 200, response.data)
        expected = calculate_pant_fabric(86, 102, 102, fabric_width=90, safety_buffer=0.1)
        self.assertEqual(response.data['raw_length_cm'], expected['raw_length_cm'])
        self.assertEqual(response.data['final_length_meters'], expected['final_length_meters'])
        self.assertEqual(response.data['placed_parts'], expected['placed_parts'])

    def test_pant_too_narrow_fabric_width_returns_400_with_message(self):
        response = APIClient().post(
            '/api/estimate-fabric/',
            self.pant_data(fabric_width=30),
            format='json',
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('Back_L', response.data['message'])

    def test_pant_rejects_kurta_fields_and_invalid_values(self):
        for extra in (
            {'height_cm': 175},
            {'fabric_width_inches': 44},
            {'chest_inches': 40},
            {'pre_shrunk': True},
            {'sleeve': 'full'},
        ):
            payload = self.pant_data(**extra)
            response = APIClient().post('/api/estimate-fabric/', payload, format='json')
            self.assertEqual(response.status_code, 400, extra)

        for field in ('waist', 'hip', 'pant_len'):
            payload = self.pant_data()
            payload.pop(field)
            response = APIClient().post('/api/estimate-fabric/', payload, format='json')
            self.assertEqual(response.status_code, 400, field)

        for field, bad_values in {
            'waist': [True, 'NaN', 'Infinity', 10, 300, None],
            'hip': [True, 'NaN', 10, 300, None],
            'pant_len': [True, 'Infinity', 5, 250, None],
            'fabric_width': [True, 'NaN', 4, 500, None],
            'safety_buffer': [True, 'Infinity', -0.1, 1.5, None],
        }.items():
            for val in bad_values:
                serializer = PantFabricEstimateSerializer(data=self.pant_data(**{field: val}))
                self.assertFalse(serializer.is_valid(), (field, val))


class KurtaFabricEstimateTests(SimpleTestCase):
    def data(self, **overrides):
        data = dict(
            height_cm=175,
            chest_inches=36,
            body_type="regular",
            fabric_width_inches=44,
            garment_type="kurta",
            garment_length_cm=88.9,
            sleeve_length_cm=58.42,
            fabric_pattern="plain",
            pre_shrunk=True,
        )
        data.update(overrides)
        return data

    def result(self, **overrides):
        serializer = FabricEstimateSerializer(data=self.data(**overrides))
        self.assertTrue(serializer.is_valid(), serializer.errors)
        return estimate_fabric(serializer.validated_data)

    def test_source_kurta_example_uses_exact_97_inches(self):
        result = self.result(
            garment_type='kurta',
            garment_style='plain',
            chest_inches=36,
            garment_length_cm=35 * 2.54,
            sleeve_length_cm=23 * 2.54,
        )
        self.assertEqual(result['calculation']['source_formula_metres'], 2.4638)
        self.assertEqual(result['estimated_fabric']['recommended_metres'], 2.75)
        self.assertEqual(result['source']['printed_page'], 94)
        self.assertIn('scert.kerala.gov.in', result['source']['url'])

    def test_kurta_route_defaults_to_plain_and_requests_actual_missing_measurements(self):
        data = self.data(
            garment_type='kurta',
            garment_length_cm=88.9,
            sleeve_length_cm=58.42,
            chest_inches=36,
        )
        response = APIClient().post('/api/estimate-fabric/', data, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['estimated_fabric']['recommended_metres'], 2.75)
        self.assertEqual(response.data['source']['printed_page'], 94)
        data.pop('garment_length_cm')
        response = APIClient().post('/api/estimate-fabric/', data, format='json')
        self.assertIsNone(response.data['estimated_fabric'])
        self.assertIn('actual chest circumference', response.data['message'])
        self.assertIn('garment_length_cm', response.data['missing_fields'])
        data['garment_style'] = 'pathani'
        response = APIClient().post('/api/estimate-fabric/', data, format='json')
        self.assertEqual(response.data['status'], 'needs_tailor_review')
        self.assertIn('Pathani', response.data['message'])
        self.assertNotIn('Trousers', response.data['message'])

    def test_missing_values_never_generate_inferred_numbers(self):
        for field in ('chest_inches', 'garment_length_cm', 'sleeve_length_cm'):
            data = self.data()
            data.pop(field)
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
        quantities = [self.result(fabric_width_inches=width)['estimated_fabric'] for width in (36, 44, 58, 60)]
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
        for overrides in ({'fabric_pattern': 'unspecified'}, {'fabric_pattern': 'patterned'}, {'pre_shrunk': False}):
            result = self.result(**overrides)
            self.assertIsNone(result['estimated_fabric'])
            self.assertIn(result['status'], ('needs_fabric_details', 'needs_tailor_review'))

    def test_unverified_cuts_and_profiles_have_no_numeric_fallback(self):
        for overrides in (
            {'garment_type': 'kurti_pant'},
            {'garment_type': 'kurta', 'garment_style': 'pathani'},
            {'body_type': 'small_tummy'},
            {'body_type': 'heavy_tummy'},
            {'body_type': 'heavy_build'},
            {'body_type': 'broad_shoulders'},
            {'body_type': 'regular', 'broad_shoulders': True},
        ):
            result = self.result(**overrides)
            self.assertEqual(result['status'], 'needs_tailor_review')
            self.assertIsNone(result['estimated_fabric'])
        self.assertEqual(self.result(body_type='trim'), self.result(body_type='regular'))
        self.assertEqual(self.result(body_type='plus'), self.result(body_type='heavy_build'))

    def test_source_width_must_fit_and_larger_width_does_not_override_it(self):
        for width in (36, 60):
            result = self.result(garment_type='kurta', chest_inches=60, fabric_width_inches=width)
            self.assertEqual(result['status'], 'needs_tailor_review')
            self.assertIsNone(result['estimated_fabric'])

    def test_measurements_and_optional_inputs_are_validated(self):
        for field, values in {
            'height_cm': [True, 'NaN', 'Infinity', 0, 139, 211, None],
            'chest_inches': [True, 'NaN', 0, 27, 61, ''],
            'fabric_width_inches': [True, 'Infinity', 0, 35, 61, None],
            'garment_length_cm': [True, 'NaN', 0, 19, 161],
            'sleeve_length_cm': [True, 'Infinity', 0, 9, 101],
            'fabric_pattern': ['cotton', '', None],
        }.items():
            for value in values:
                serializer = FabricEstimateSerializer(data=self.data(**{field: value}))
                self.assertFalse(serializer.is_valid(), (field, value))
        serializer = FabricEstimateSerializer(data=self.data(garment_length_cm=150, height_cm=140))
        self.assertFalse(serializer.is_valid())

    def test_bad_requests_remain_400(self):
        for data in ([], [1], [{}], 'hello', 175, self.data(height_inches=70), self.data(garment_type='saree'), self.data(method='lookup')):
            response = APIClient().post('/api/estimate-fabric/', data, format='json')
            self.assertEqual(response.status_code, 400, response.content)
