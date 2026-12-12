// The space itself: one three.js scene with a sky and a cloud of points, drawn on the canvas that
// stays behind every page. index.ts decides which worlds it's between and how far along it is.
import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  Color,
  ColorManagement,
  CustomBlending,
  DynamicDrawUsage,
  LinearSRGBColorSpace,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { additive, fog, formation, worldIndex } from './formations';
import { pointFragment, pointVertex, skyFragment, skyVertex } from './shaders';
import { homeDarkSky, worldMeta } from '../../data/worlds';

// Colors here are the same hex values as the CSS, used as they are, so the space and the page agree.
ColorManagement.enabled = false;

export interface Frame {
  from: string;
  to: string;
  /** 0 is all `from`, 1 is all `to`. */
  mix: number;
  /** Seconds. Held still with reduced motion. */
  time: number;
  /** How far the space steps back behind text, 0 to 1. */
  dim: number;
  /** Pointer in normalized device coordinates. */
  pointer: [number, number];
  pointerAmt: number;
  /** Vertical drift with the scroll, in world units. */
  drift: number;
  reduce: boolean;
}

const FOV = 40;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Space {
  readonly n: number;
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(FOV, 1, 0.1, 200);
  private geo = new BufferGeometry();
  private points: ShaderMaterial;
  private sky: ShaderMaterial;
  private from = '';
  private to = '';
  private dark: boolean;
  private look = new Vector2();
  private zoom = 1;
  private shiftX = 0;
  private skyA = [new Color(), new Color()];
  private skyB = [new Color(), new Color()];

  constructor(canvas: HTMLCanvasElement, n: number, dark: boolean) {
    this.n = n;
    this.dark = dark;
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, n > 15000 ? 2 : 1.5));
    this.camera.position.set(0, 0, 14);

    const attr = (name: string, size: number, dynamic = true) => {
      const a = new BufferAttribute(new Float32Array(n * size), size);
      if (dynamic) a.setUsage(DynamicDrawUsage);
      this.geo.setAttribute(name, a);
      return a;
    };
    attr('position', 3);
    attr('aTo', 3);
    attr('aColFrom', 4);
    attr('aColTo', 4);
    attr('aSK', 4);
    const rand = attr('aRand', 4, false);
    for (let i = 0; i < rand.array.length; i++) (rand.array as Float32Array)[i] = Math.random();

    this.points = new ShaderMaterial({
      vertexShader: pointVertex,
      fragmentShader: pointFragment,
      uniforms: {
        uTime: { value: 0 },
        uMix: { value: 0 },
        uFrom: { value: 0 },
        uTo: { value: 0 },
        uScale: { value: 1 },
        uPointer: { value: new Vector2(9, 9) },
        uPointerAmt: { value: 0 },
        uReduce: { value: 0 },
        uSwirl: { value: 1 },
        uShift: { value: new Vector3() },
        uZoom: { value: 1 },
        uDim: { value: 0 },
        uAspect: { value: 1 },
        uFogFrom: { value: 0 },
        uFogTo: { value: 0 },
        uAdd: { value: 0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      // Premultiplied: uAdd slides each world between painting its points and adding them as light.
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    });
    const cloud = new Points(this.geo, this.points);
    cloud.frustumCulled = false;

    this.sky = new ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      uniforms: { uTop: { value: new Color() }, uBottom: { value: new Color() } },
      depthTest: false,
      depthWrite: false,
    });
    const backdrop = new Mesh(new PlaneGeometry(2, 2), this.sky);
    backdrop.frustumCulled = false;
    backdrop.renderOrder = -1;

    this.scene.add(backdrop, cloud);
  }

  /** Home's colors follow the system's dark mode. */
  setDark(dark: boolean) {
    if (dark === this.dark) return;
    this.dark = dark;
    const [a, b] = [this.from, this.to];
    this.from = this.to = '';
    this.setPair(a, b);
  }

  private skyOf(world: string): [string, string] {
    // The pad is home without the table, under home's sky.
    if ((world === 'home' || world === 'pad') && this.dark) return homeDarkSky;
    if (world === 'pad') return worldMeta.home.sky;
    return (worldMeta[world] ?? worldMeta.home).sky;
  }

  /** Loads the two worlds the space is between. */
  setPair(from: string, to: string) {
    if (from === this.from && to === this.to) return;
    const g = this.geo;
    const a = formation(from, this.n, this.dark);
    const b = formation(to, this.n, this.dark);
    (g.getAttribute('position').array as Float32Array).set(a.pos);
    (g.getAttribute('aTo').array as Float32Array).set(b.pos);
    (g.getAttribute('aColFrom').array as Float32Array).set(a.col);
    (g.getAttribute('aColTo').array as Float32Array).set(b.col);
    const sk = g.getAttribute('aSK').array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      sk[i * 4] = a.sk[i * 2];
      sk[i * 4 + 1] = a.sk[i * 2 + 1];
      sk[i * 4 + 2] = b.sk[i * 2];
      sk[i * 4 + 3] = b.sk[i * 2 + 1];
    }
    for (const name of ['position', 'aTo', 'aColFrom', 'aColTo', 'aSK']) g.getAttribute(name).needsUpdate = true;

    const u = this.points.uniforms;
    u.uFrom.value = worldIndex[from] ?? 0;
    u.uTo.value = worldIndex[to] ?? 0;
    u.uFogFrom.value = fog[from] ?? 0;
    u.uFogTo.value = fog[to] ?? 0;
    // Scattered points wait under the sky of the world they're about to become.
    const [ta, ba] = this.skyOf(from === 'scatter' ? to : from);
    const [tb, bb] = this.skyOf(to);
    this.skyA[0].set(ta);
    this.skyA[1].set(ba);
    this.skyB[0].set(tb);
    this.skyB[1].set(bb);
    this.from = from;
    this.to = to;
  }

  resize(width: number, height: number) {
    this.renderer.setSize(width, height, false);
    // Worlds are composed for a wide window with text on the left. On a tall one, the words run the
    // full width under a window onto the world, so the worlds come to the middle, shrink to fit, and
    // rise to the top quarter of the screen. The rise is a shift lens: the picture moves up without
    // tilting the camera, so floors stay floors.
    const wide = smooth(0.6, 1.5, width / height);
    this.zoom = 0.58 + 0.42 * wide;
    this.shiftX = -2.4 * (1 - wide);
    const lift = Math.round(height * 0.27 * (1 - wide));
    const tall = height + 2 * lift;
    const half = (FOV / 2) * (Math.PI / 180);
    this.camera.fov = (2 * Math.atan((Math.tan(half) * tall) / height) * 180) / Math.PI;
    this.camera.aspect = width / tall;
    if (lift > 0) this.camera.setViewOffset(width, tall, 0, 2 * lift, width, height);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    const u = this.points.uniforms;
    u.uScale.value = this.renderer.getDrawingBufferSize(new Vector2()).y / (2 * Math.tan(half));
    u.uAspect.value = width / height;
  }

  frame(f: Frame) {
    this.setPair(f.from, f.to);
    const u = this.points.uniforms;
    u.uTime.value = f.time;
    u.uMix.value = f.mix;
    u.uDim.value = f.dim;
    u.uReduce.value = f.reduce ? 1 : 0;
    u.uSwirl.value = f.reduce ? 0 : 1;
    u.uPointerAmt.value = f.pointerAmt;
    (u.uPointer.value as Vector2).set(f.pointer[0], f.pointer[1]);
    u.uZoom.value = this.zoom;
    (u.uShift.value as Vector3).set(this.shiftX, f.drift, 0);

    // The sky and the blending change over the middle of the move, while the words are out of the way.
    const e = smooth(0.3, 0.7, f.mix);
    u.uAdd.value = (additive[f.from] ?? 0) * (1 - e) + (additive[f.to] ?? 0) * e;
    (this.sky.uniforms.uTop.value as Color).copy(this.skyA[0]).lerp(this.skyB[0], e);
    (this.sky.uniforms.uBottom.value as Color).copy(this.skyA[1]).lerp(this.skyB[1], e);

    // The camera leans a little toward the pointer.
    const k = f.reduce ? 1 : 0.06;
    const tx = f.pointerAmt ? f.pointer[0] * 0.6 : 0;
    const ty = f.pointerAmt ? f.pointer[1] * 0.35 : 0;
    this.look.x += (tx - this.look.x) * k;
    this.look.y += (ty - this.look.y) * k;
    this.camera.position.set(this.look.x, this.look.y, 14);
    this.camera.lookAt(0, 0, 0);

    this.renderer.render(this.scene, this.camera);
  }
}
