import {
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  Shape,
  SRGBColorSpace,
  Texture,
  Vector2,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { corners, MARK_ARROW, MARK_TURNS } from "@/lib/mark";
import { pause } from "@/lib/near";
import { loop, type Show } from "@/lib/stage";
import { openingAt } from "./opening-timeline";

/** The window in the scene, in the proportions of the app's own. */
const WIDTH = 9.8;
const HEIGHT = 6.6;
/** The mark's box is this wide before it opens. */
const MARK = 4.4;
/** The arrows shrink to this part of themselves on their way out, and stop this far from the edge. */
const SMALL = 0.26;
const GAP = 0.2;
const RADIUS = 0.18;
const FIELD = 28;

const vertex = /* glsl */ `
  varying vec2 place;
  void main() {
    place = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// The part of the window's picture that is open so far, with round corners and a thin edge.
const fragment = /* glsl */ `
  uniform sampler2D picture;
  uniform vec2 whole;
  uniform vec2 half_open;
  uniform float radius;
  uniform vec3 edge;
  varying vec2 place;
  void main() {
    float r = min(radius, min(half_open.x, half_open.y));
    vec2 q = abs(place) - half_open + r;
    float outside = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
    float soft = fwidth(outside);
    float alpha = 1.0 - smoothstep(-soft, soft, outside);
    if (alpha < 0.01) discard;
    vec3 colour = texture2D(picture, place / whole + 0.5).rgb;
    colour = mix(colour, edge, smoothstep(-0.03 - soft, -0.03 + soft, outside));
    gl_FragColor = vec4(colour, alpha);
    #include <colorspace_fragment>
  }
`;

/** The mark whose arrows push the app's window open. `progress` says how far, from 0 to 1. */
export async function openingScene(canvas: HTMLCanvasElement, box: HTMLElement, progress: () => number): Promise<Show> {
  // Decoded away from the page's own thread, and the right way up for WebGL.
  const file = await (await fetch("/shots/window.webp")).blob();
  const picture = new Texture(await createImageBitmap(file, { imageOrientation: "flipY" }));
  picture.flipY = false;
  picture.needsUpdate = true;
  picture.colorSpace = SRGBColorSpace;
  picture.minFilter = LinearMipmapLinearFilter;

  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(new Color("#0b0b0e"));
  picture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  await pause();
  renderer.initTexture(picture);
  await pause();

  const scene = new Scene();
  const rooms = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const reflections = rooms.fromScene(room, 0.04);
  scene.environment = reflections.texture;
  scene.environmentIntensity = 0.32;
  await pause();
  const lamp = new DirectionalLight("#ffffff", 1.5);
  lamp.position.set(-3, 5, 8);
  scene.add(lamp);

  const all = new Group();
  scene.add(all);

  const arrow = new ExtrudeGeometry(new Shape(corners(MARK_ARROW).map(([x, y]) => new Vector2(x, y))), {
    depth: 8,
    bevelThickness: 1.6,
    bevelSize: 0.9,
    bevelOffset: -0.5,
    bevelSegments: 4,
  });
  arrow.translate(0, 0, -4);
  const metal = new MeshStandardMaterial({
    color: "#ff4258",
    metalness: 0.1,
    roughness: 0.42,
    emissive: "#0f7a4a",
    emissiveIntensity: 0.35,
  });
  const arrows = MARK_TURNS.map((degrees) => {
    const arm = new Group();
    arm.rotation.z = -(degrees * Math.PI) / 180;
    const mesh = new Mesh(arrow, metal);
    arm.add(mesh);
    all.add(arm);
    return { mesh, reach: (degrees % 180 === 0 ? HEIGHT : WIDTH) / 2 + GAP };
  });

  const pane = new PlaneGeometry(WIDTH, HEIGHT);
  const glass = new ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    uniforms: {
      picture: { value: picture },
      whole: { value: new Vector2(WIDTH, HEIGHT) },
      half_open: { value: new Vector2() },
      radius: { value: RADIUS },
      edge: { value: new Color("#3a3a42") },
    },
  });
  const window = new Mesh(pane, glass);
  all.add(window);

  const camera = new PerspectiveCamera(FIELD, 1, 0.1, 100);
  /** The distance from which a box of this size fits the canvas. */
  const fit = (width: number, height: number) =>
    Math.max(height, width / camera.aspect) / 2 / Math.tan((FIELD * Math.PI) / 360);

  let shown = -1;
  const resize = new ResizeObserver(() => {
    renderer.setSize(box.clientWidth, box.clientHeight, false);
    camera.aspect = box.clientWidth / Math.max(1, box.clientHeight);
    shown = -1;
  });
  resize.observe(box);

  const draw = () => {
    const p = progress();
    if (Math.abs(p - shown) < 1e-5) return;
    shown = p;
    const at = openingAt(p);
    all.rotation.set(at.tilt, at.turn, 0);
    const size = (MARK / 100) * (1 + (SMALL - 1) * at.spread);
    for (const { mesh, reach } of arrows) {
      mesh.scale.setScalar(size);
      mesh.position.y = reach * at.spread;
    }
    glass.uniforms.half_open.value.set((WIDTH / 2) * at.open, (HEIGHT / 2) * at.open);
    window.visible = at.open > 0;
    const arm = (MARK / 100) * SMALL * 50 + GAP;
    const near = fit(MARK * 1.3, MARK * 1.3);
    const far = fit((WIDTH + 2 * arm) * 1.02, (HEIGHT + 2 * arm) * 1.02);
    camera.position.z = near + (far - near) * at.camera;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  // The window too, which is hidden at first and would else be prepared in the middle of the scene.
  await renderer.compileAsync(scene, camera);

  const lost = new Promise((gone) => canvas.addEventListener("webglcontextlost", gone, { once: true }));
  const run = loop(draw);
  return {
    ...run,
    lost,
    dispose() {
      run.pause();
      resize.disconnect();
      arrow.dispose();
      metal.dispose();
      pane.dispose();
      glass.dispose();
      picture.dispose();
      reflections.dispose();
      room.dispose();
      rooms.dispose();
      renderer.dispose();
    },
  };
}
