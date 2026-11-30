from ..contracts import GarmentVideoDefinition, VideoStyle

# One provider take, delivered unchanged: no enlarged detail crops or local cuts.
PROMPT = (
    '8s continuous FRONT view: face, chest and buttons face lens throughout. '
    '0-3s adjust sleeve once, whole kurta visible. 3-5s widen to head-to-toe. '
    '5-8s TWO slow steps TOWARD lens; camera retreats. Feet/floor visible. '
    'Exact source person, fabric colour/print scale/texture/details, scene/light.'
)

DEFINITION = GarmentVideoDefinition(
    'kurta', 'Kurta', 'kurta_commercial',
    (
        VideoStyle('kurta_commercial', 'Kurta front presentation & walk', 'fabric-gimme-kurta-commercial-v9', PROMPT,
                   '8s: front view of the whole kurta with a light sleeve adjustment (0-3s), gentle zoom-out (3-5s), then two slow full-body forward steps (5-8s). Continuous shot; no extreme close-ups. Faces the camera throughout.',
                   camera_motion='zoom_out'),
    ), 'Use a sharp, front-facing full-body image showing the neckline, sleeves, complete kurta and both feet with space below them.',
)
