from ..contracts import GarmentVideoDefinition, VideoStyle

# AI supplies motion; kurta_details fixes sleeve/neckline/widening shot framing.
PROMPT = (
    '0-2s face lens; lightly straighten one sleeve edge once. 2-3.5s rest hands. '
    '3.5-8s TWO slow small forward steps. Camera retreats: keep head, both feet and floor margin visible throughout. '
    'Always face lens. Exact source fabric colour/print scale/texture/details, person, background/light.'
)

DEFINITION = GarmentVideoDefinition(
    'kurta', 'Kurta', 'kurta_commercial',
    (
        VideoStyle('kurta_commercial', 'Kurta cinematic commercial', 'fabric-gimme-kurta-commercial-v6', PROMPT,
                   '8s: sleeve detail, neckline detail, then zoom out to a full-body front walk with both feet visible. Faces the camera throughout.',
                   renderer='kurta_details', allow_cuts=True, camera_motion='zoom_out'),
    ), 'Use a sharp, front-facing full-body image showing the neckline, sleeves, complete kurta and both feet with space below them.',
)
