from ..contracts import GarmentVideoDefinition, VideoStyle

# One provider take, delivered unchanged: no enlarged detail crops or local cuts.
PROMPT = (
    'Uncut; no turns/back view/dissolve. Chest faces lens. '
    '0-3s show whole kurta; lightly adjust sleeve once. 3-5s gently pull camera out to full body. '
    '5-8s TWO slow forward steps; camera retreats, head/feet/floor visible. '
    'Exact source person, fabric colour/print scale/texture/details, background/light.'
)

DEFINITION = GarmentVideoDefinition(
    'kurta', 'Kurta', 'kurta_commercial',
    (
        VideoStyle('kurta_commercial', 'Kurta front presentation & walk', 'fabric-gimme-kurta-commercial-v8', PROMPT,
                   '8s: front view of the whole kurta with a light sleeve adjustment (0-3s), gentle zoom-out (3-5s), then two slow full-body forward steps (5-8s). Continuous shot; no extreme close-ups. Faces the camera throughout.',
                   camera_motion='zoom_out'),
    ), 'Use a sharp, front-facing full-body image showing the neckline, sleeves, complete kurta and both feet with space below them.',
)
