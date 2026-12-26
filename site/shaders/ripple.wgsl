struct Water {
  // Width of the picture by its height.
  aspect: f32,
  // The place of each wave, downwards, and its age in seconds. Below 0 there is none.
  waves: array<vec4f, 6>,
}
@group(0) @binding(0) var<uniform> water: Water;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var smooth_sampler: sampler;

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  var shift = vec2f(0);
  var shine = 0.0;
  for (var i = 0; i < 6; i++) {
    let wave = water.waves[i];
    let age = wave.z;
    if (age < 0.0) { continue; }
    let away = (uv - wave.xy) * vec2f(water.aspect, 1.0);
    let distance = length(away);
    // The ring grows by this many heights of the picture a second, and is this wide.
    let front = age * 0.85;
    let across = (distance - front) / 0.16;
    let ring = sin(across * 5.0) * exp(-across * across * 2.2);
    let strength = exp(-age * 1.7) * (1.0 - smoothstep(1.7, 2.4, age));
    let height = ring * strength;
    shift += away / max(distance, 0.001) / vec2f(water.aspect, 1.0) * height * 0.055;
    shine += height;
  }
  // The colours part a little where the water bends most.
  let red = textureSampleLevel(picture, smooth_sampler, clamp(uv - shift * 1.12, vec2f(0), vec2f(1)), 0.0).r;
  let green = textureSampleLevel(picture, smooth_sampler, clamp(uv - shift, vec2f(0), vec2f(1)), 0.0).g;
  let blue = textureSampleLevel(picture, smooth_sampler, clamp(uv - shift * 0.88, vec2f(0), vec2f(1)), 0.0).b;
  return vec4f(vec3f(red, green, blue) * (1.0 + 0.35 * shine), 1.0);
}
