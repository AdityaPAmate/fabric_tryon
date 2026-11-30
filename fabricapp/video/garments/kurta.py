from ..contracts import GarmentVideoDefinition, VideoStyle

# AI supplies motion; kurta_details fixes sleeve/neckline/widening shot framing.
PROMPT = (
    'Uncut; no dissolve, turns or back view. Chest faces lens throughout. '
    '0-2s lightly adjust sleeve once; 2-3.5s rest hands. '
    '3.5-8s TWO slow forward steps; only camera retreats. Keep head, feet and floor margin visible. '
    'Exact source person, fabric colour/print scale/texture/details, background/light.'
)

DEFINITION = GarmentVideoDefinition(
    'kurta', 'Kurta', 'kurta_commercial',
    (
        VideoStyle('kurta_commercial', 'Kurta cinematic commercial', 'fabric-gimme-kurta-commercial-v7', PROMPT,
                   '8s: sleeve detail, neckline detail, then zoom out to a full-body front walk with both feet visible. Faces the camera throughout.',
                   renderer='kurta_details', allow_cuts=True, camera_motion='zoom_out'),
    ), 'Use a sharp, front-facing full-body image showing the neckline, sleeves, complete kurta and both feet with space below them.',
)
