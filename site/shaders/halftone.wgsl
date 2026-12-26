struct Field {
  // The canvas in its own pixels, and one cell of the grid.
  size: vec2f,
  cell: f32,
  // Seconds, for the beam.
  time: f32,
  // Width of the picture by its height.
  aspect: f32,
  // How hard the pointer pushes, from 0 to 1, how far it reaches, and where it is.
  push: f32,
  reach: f32,
  pointer: vec2f,
  // Left, top, right and bottom of the words, which stay readable.
  calm: vec4f,
}
@group(0) @binding(0) var<uniform> field: Field;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var smooth_sampler: sampler;

// The lamp in the picture, from 0 to 1.
const LAMP = vec2f(0.506, 0.394);

/// Where a place of the canvas is in the picture, which covers it.
fn in_picture(at: vec2f) -> vec2f {
  let canvas_aspect = field.size.x / field.size.y;
  let part = select(vec2f(1.0, field.aspect / canvas_aspect), vec2f(canvas_aspect / field.aspect, 1.0), canvas_aspect < field.aspect);
  return (at / field.size - 0.5) * part + 0.5;
}

fn seen(uv: vec2f) -> vec3f {
  return textureSampleLevel(picture, smooth_sampler, uv, 0.0).rgb;
}

/// The light of the turning lamp at a place of the picture.
fn beam(uv: vec2f) -> f32 {
  let away = (uv - LAMP) * vec2f(field.aspect, 1.0);
  let distance = length(away);
  let turn = field.time * 0.42;
  // Seen from the side a turning beam sweeps out, narrows and comes back on the other side.
  let along = abs(cos(turn));
  let side = sign(away.x) * sign(cos(turn));
  let height = abs(away.y) / max(abs(away.x), 0.001);
  let cone = exp(-height * height * 26.0) * smoothstep(-0.2, 0.6, side) * along;
  let halo = exp(-distance * distance * 90.0) * (0.5 + 0.5 * (1.0 - along));
  return (cone * exp(-distance * 1.3) * 0.34 + halo * 0.5) * smoothstep(0.02, 0.05, distance);
}

@fragment
fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let page = vec3f(11.0, 11.0, 14.0) / 255.0;
  let most = field.cell * 0.5;
  // An even grid, with what is left over shared by both sides.
  let count = floor(field.size / field.cell);
  let first = (field.size - count * field.cell) * 0.5;
  let home = floor((position.xy - first) / field.cell);
  var colour = page;
  // A dot can lean into a neighbour's cell, so the neighbours are looked at too.
  for (var y = -2; y <= 2; y++) {
    for (var x = -2; x <= 2; x++) {
      let cell = home + vec2f(f32(x), f32(y));
      if (any(cell < vec2f(0)) || any(cell >= count)) { continue; }
      let centre = first + (cell + 0.5) * field.cell;
      let uv = in_picture(centre);
      let q = field.cell * 0.25 / field.size;
      let ink = (seen(uv + vec2f(q.x, q.y)) + seen(uv + vec2f(-q.x, q.y)) + seen(uv + vec2f(q.x, -q.y)) + seen(uv - q)) * 0.25;
      let light = beam(uv);
      let bright = dot(ink, vec3f(0.2126, 0.7152, 0.0722));
      let radius = min(most * (0.13 + 1.15 * pow(bright, 0.55) + light), most * 0.98);
      // Away from the pointer, and never over the edge of the frame.
      let away = centre - field.pointer;
      let distance = length(away);
      let lean = field.push * exp(-distance * distance / (field.reach * field.reach)) * field.cell * 1.6;
      let rim = vec2f(radius + 2.0);
      let place = clamp(centre + away / max(distance, 1.0) * lean, rim, field.size - rim);
      let inside = clamp(radius - length(position.xy - place) + 0.5, 0.0, 1.0);
      // The picture's own colour, lifted so that a dot of it is as light as the whole cell was.
      let lifted = pow(ink, vec3f(0.72)) * 1.25 + vec3f(0.055, 0.07, 0.10) + vec3f(1.0, 0.82, 0.5) * light * 0.75;
      colour = mix(colour, min(lifted, vec3f(1)), inside);
    }
  }
  let outside = max(field.calm.xy - position.xy, position.xy - field.calm.zw);
  let strength = mix(0.4, 1.0, smoothstep(0.0, field.cell * 14.0, length(max(outside, vec2f(0)))));
  return vec4f(mix(page, colour, strength), 1.0);
}
