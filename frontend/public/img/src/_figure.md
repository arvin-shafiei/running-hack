# Runner figure construction notes

The athlete in hero.svg / og.svg is built as an **articulated skeleton**, not a
filled blob. Limbs are round-capped strokes whose width encodes the body part
(thigh 26 → shin 19 → upper arm 17 → forearm 13), which is what makes the pose
read anatomically instead of as a crossing-signal pictogram.

Joint coordinates, local space (origin = pelvis), mid-stride drive phase,
running right-to-left, viewed three-quarter from the front-left:

  head centre      (  6, -150)  r 21
  neck             (  4, -124)
  shoulder L       ( -16, -116)   (near side, driving back)
  shoulder R       ( 22, -114)   (far side, driving forward)
  elbow L          ( -58,  -86)
  elbow R          ( 60,  -96)
  wrist L          ( -88,  -40)
  wrist R          ( 44,  -140)  (far hand punched up by the face)
  pelvis           (  0,    0)
  hip L            ( -16,    4)
  hip R            ( 18,    2)
  knee L           ( -46,   66)  (trailing leg, folded, heel to glute)
  knee R           ( 54,   44)   (lead leg, driving forward + down)
  ankle L          ( -18,  118)  (folded under)
  ankle R          ( 86,  126)
  toe L            ( -10,  136)
  toe R            (108,  132)

Spine is a slight forward lean: pelvis (0,0) → neck (4,-124) bowed through
(-2,-64) so the chest leads. Torso is a filled quad hips→shoulders over the
top of the stroked limbs.

Lighting: key is lime (#c8f83f) from the RIGHT/BEHIND, so rim highlights sit on
the right edge of each limb; body fill stays near-black (#05070b → #10141d).
