// The space's shaders. Every point has a resting place in the world it's leaving and in the world it's
// heading to (formations.ts). The vertex shader moves it the way each world moves, then flies it from
// one to the other as uMix goes from 0 to 1, each point leaving at its own moment and swirling on the way.
//
// World numbers match worldIndex in formations.ts: 0 to 9 are home and the projects, 10 is experience
// and 11 is education.

export const pointVertex = /* glsl */ `
uniform float uTime;
uniform float uMix;
uniform int uFrom;
uniform int uTo;
uniform float uScale;
uniform vec2 uPointer;
uniform float uPointerAmt;
uniform float uReduce;
uniform float uSwirl;
uniform vec3 uShift;
uniform float uZoom;
uniform float uDim;
uniform float uAspect;
uniform float uFogFrom;
uniform float uFogTo;

attribute vec3 aTo;
attribute vec4 aColFrom;
attribute vec4 aColTo;
attribute vec4 aSK;
attribute vec4 aRand;

varying vec4 vColor;
varying float vStreak;
varying float vSquare;

const float PI = 3.14159265;
const float TAU = 6.2831853;

vec2 rot(vec2 v, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

// The handheld is built flat in its own frame; this turns it toward you and puts it in place.
vec3 device(vec3 q) {
  q.xz = rot(q.xz, 0.26);
  q.yz = rot(q.yz, -0.16);
  return q + vec3(3.8, -0.4, -1.0);
}

// Moves one point the way its world moves. p is where it rests; the result is where it is now.
vec3 move(int w, vec3 p, float k, vec4 r, float t, inout vec4 col, inout float size, inout float streak, inout float square) {
  if (w == 0) {
    // Home: the pad breathes; the table turns.
    if (k < 0.5) {
      p.y += 0.1 * sin(p.x * 0.35 + t * 0.5) * cos(p.z * 0.3 + t * 0.35);
    } else {
      vec2 c = vec2(4.2, -1.5);
      p.xz = c + rot(p.xz - c, t * 0.12);
    }
  } else if (w == 1) {
    // Haze: rain falls at a slant, lamps flicker, fog drifts.
    if (k < 0.5) {
      p.y = mod(p.y + 8.0 - t * (6.0 + r.x * 3.0), 16.0) - 8.0;
      p.x += p.y * 0.05;
      streak = 1.0;
    } else if (k < 1.5) {
      col.a *= 0.82 + 0.18 * sin(t * 6.0 + r.y * 40.0) * sin(t * 2.3 + r.z * 17.0);
    } else if (k < 2.5) {
      p.x += sin(t * 0.06 + r.y * TAU) * 1.8;
      p.y += sin(t * 0.045 + r.z * TAU) * 0.25;
    }
  } else if (w == 2) {
    // INK DRIFT: dots stream outward along the speed lines.
    if (k < 0.5) {
      vec2 vp = vec2(1.9, 0.5);
      vec2 d = p.xy - vp;
      float rr = length(d);
      vec2 dir = d / max(rr, 0.0001);
      float R = 1.7 + mod(rr - 1.7 + t * (5.0 + r.x * 7.0), 13.0);
      p.xy = vp + dir * R;
      size *= 0.7 + R * 0.06;
      col.a *= smoothstep(1.7, 3.0, R);
    }
  } else if (w == 3) {
    // Saltmoss Harbor, shot on twos like stop motion.
    float ts = floor(t * 12.0) / 12.0;
    if (k < 1.5) {
      float h = 0.32 * sin(p.x * 0.45 + ts * 1.1) + 0.22 * sin(p.z * 0.6 - ts * 0.9 + p.x * 0.2) + 0.1 * sin((p.x + p.z) * 1.3 + ts * 1.7);
      p.y += h;
      float crest = smoothstep(0.22, 0.5, h);
      if (k < 0.5) col.rgb = mix(col.rgb, vec3(1.0, 0.96, 0.86), crest * 0.7);
      else col.a *= crest;
    } else if (k < 2.5) {
      vec3 c = vec3(6.0, 2.65, -10.0);
      vec3 q = p - c;
      q.xz = rot(q.xz, ts * 0.9);
      p = c + q;
    } else if (k > 3.5 && k < 4.5) {
      p.y += sin(ts * 2.2) * 0.07;
    } else if (k > 4.5) {
      p.x = -16.0 + mod(p.x + 16.0 + ts * 0.15, 36.0);
    }
  } else if (w == 4) {
    // Slop Shop: square pixels; tokens rise off the roof and fade out.
    square = 1.0;
    if (k < 0.5) {
      float H = 9.0;
      float y = mod(p.y - 2.5 + t * (0.7 + r.x * 0.9), H);
      p.y = 2.5 + y;
      p.x += sin(y * 0.9 + r.y * TAU) * 0.5 * (y / H) + (r.z - 0.5) * y * 0.45;
      p.xy = floor(p.xy / 0.1) * 0.1;
      // Burned through before they reach the top of the window, where the navigation is.
      col.a *= 1.0 - smoothstep(H * 0.2, H * 0.55, y);
    } else if (k > 1.5 && k < 2.5) {
      col.a *= 0.5 + 0.5 * step(0.4, fract(t * 0.6 + r.y * 5.0));
    }
  } else if (w == 5) {
    // Game Dev Library: pulses run down the bus toward the tower.
    if (k < 0.5) {
      p.z = 9.0 - mod(9.0 - p.z + t * (7.0 + r.x * 5.0), 55.0);
      col.a *= smoothstep(-46.0, -32.0, p.z);
    } else if (k < 1.5) {
      col.a *= 0.6 + 0.4 * sin(t * 2.5 + r.y * 30.0);
    } else if (k < 2.5) {
      p.y += sin(t * 0.3 + r.y * TAU) * 0.4;
      p.x += sin(t * 0.2 + r.z * TAU) * 0.4;
    }
  } else if (w == 6) {
    // Handheld: the GPU draws a frame tile by tile, in raster order, again and again.
    if (k > 0.5 && k < 1.5) {
      float cols = 16.0;
      float rows = 9.0;
      float cx = floor(clamp((p.x + 2.2) / 4.4, 0.0, 0.999) * cols);
      float cy = floor(clamp((1.25 - p.y) / 2.5, 0.0, 0.999) * rows);
      float idx = cy * cols + cx;
      float sweep = fract(t / 2.6) * cols * rows * 1.25;
      float lit = step(idx, sweep);
      float fresh = lit * (1.0 - smoothstep(0.0, 6.0, sweep - idx));
      vec2 uv = vec2((p.x + 2.2) / 4.4, (p.y + 1.25) / 2.5);
      vec3 sky = mix(vec3(0.45, 0.38, 0.86), vec3(0.98, 0.74, 0.86), uv.y);
      float hill = 0.36 + 0.07 * sin(uv.x * 9.0) + 0.04 * sin(uv.x * 23.0);
      vec3 img = uv.y < hill ? mix(vec3(0.2, 0.17, 0.4), vec3(0.34, 0.28, 0.6), uv.y / hill) : sky;
      float sun = 1.0 - smoothstep(0.085, 0.1, distance(uv * vec2(1.76, 1.0), vec2(1.28, 0.68)));
      img = mix(img, vec3(1.0, 0.88, 0.6), sun);
      col.rgb = mix(col.rgb, img, lit);
      col.rgb = mix(col.rgb, vec3(1.0), fresh * 0.7);
      col.a = mix(col.a, 0.95, lit);
      p = device(p);
    } else if (k > 2.5 && k < 3.5) {
      p = device(p);
    } else if (k > 1.5 && k < 2.5) {
      // The frame-time trace scrolls by, holding its line.
      float a = p.x + t * 1.6;
      p.y += 0.05 * sin(a * 9.1) + 0.035 * sin(a * 23.7 + 1.3);
      p.y += smoothstep(0.035, 0.0, abs(fract(a * 0.09) - 0.5)) * 0.45;
    } else if (k > 3.5 && k < 4.5) {
      float core = floor((p.x - 7.8) / 0.75) + floor((p.y + 3.7) / 0.75) * 3.0;
      col.a *= 0.45 + 0.55 * (0.5 + 0.5 * sin(t * 3.0 + core * 1.7));
    }
  } else if (w == 7) {
    // Sower: seeds fly from the hand in arcs and land in the furrows; sprouts sway.
    if (k < 0.5) {
      float s = fract(t * 0.16 + r.x);
      // The hand is just off the top left corner, so the seeds come in from outside the frame.
      vec3 hand = vec3(-8.0, 5.2, 3.0);
      vec3 q = mix(hand, p, s);
      q.y += sin(PI * s) * (1.2 + r.y * 2.0);
      col.a *= smoothstep(0.0, 0.06, s) * (1.0 - smoothstep(0.92, 1.0, s) * 0.6);
      p = q;
    } else if (k < 1.5) {
      p.x += sin(t * 1.2 + p.x * 0.8 + r.y * 2.0) * 0.03;
    }
  } else if (w == 8) {
    // BetterDollar: the rosette's rings turn against each other.
    if (k < 1.5) {
      vec2 c = vec2(3.4, 0.3);
      float dir = k < 0.5 ? 1.0 : -1.0;
      p.xy = c + rot(p.xy - c, t * 0.035 * dir);
    }
  } else if (w == 9) {
    // Prosody: the narrator reads down the left page; the voice moves below.
    float readY = 2.95 - fract(t * 0.03) * 6.0;
    if (k < 0.5) {
      float near = (1.0 - smoothstep(0.1, 0.42, abs(p.y - readY))) * step(p.x, 3.9);
      col.rgb = mix(col.rgb, vec3(1.0, 0.353, 0.561), near);
      col.a = mix(col.a, 0.95, near);
    } else if (k < 1.5) {
      p.y += readY;
    } else if (k < 2.5) {
      float amp = 0.55 * (0.55 + 0.45 * sin(p.x * 0.37 - t * 0.8)) * (0.6 + 0.4 * sin(p.x * 1.7 + t * 2.1));
      p.y += (r.y * 2.0 - 1.0) * amp;
    } else if (k > 3.5) {
      p.y += sin(t * 0.1 + r.z * TAU) * 0.3;
    }
  } else if (w == 10) {
    // Experience: a new version rolls across the cluster pod by pod, left to right. Each pod drains,
    // then comes back up in the new color with a flash. The next rollout takes it back.
    if (k > 0.5 && k < 1.5) {
      square = 1.0;
      float order = (k - 1.0) / 0.4;
      float phase = t * 0.08;
      float front = fract(phase) * 1.4 - 0.2;
      float since = front - order;
      float done = step(0.0, since);
      float flash = done * (1.0 - smoothstep(0.0, 0.1, since));
      float drain = (1.0 - done) * smoothstep(-0.08, 0.0, since);
      vec3 blue = vec3(0.61, 0.75, 0.93);
      vec3 yellow = vec3(1.0, 0.82, 0.37);
      bool odd = mod(floor(phase), 2.0) > 0.5;
      col.rgb = mix(odd ? yellow : blue, odd ? blue : yellow, done);
      col.rgb = mix(col.rgb, vec3(1.0), flash * 0.85);
      col.a *= 1.0 - drain * 0.75;
      size *= 1.0 + flash * 0.5;
      // Lifted off the plane as it starts, along the plane's normal (formations.ts tilts it by 0.95).
      p += vec3(0.0, 0.5817, 0.8134) * flash * 0.25;
    } else if (k > 1.5 && k < 2.5) {
      // Requests fly down from the load balancer to the nodes.
      float s = fract(t * 0.3 + r.x);
      p = mix(vec3(4.1, 3.75, -5.5), p, s);
      col.a *= smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.85, 1.0, s));
    } else if (k > 3.5 && k < 4.5) {
      col.a *= 0.6 + 0.4 * sin(t * 3.0 + r.y * 2.0);
    } else if (k > 4.5) {
      p.x += sin(t * 0.09 + r.y * TAU) * 0.35;
      p.y += sin(t * 0.12 + r.z * TAU) * 0.35;
    }
  } else if (w == 11) {
    // Education: the tree is walked depth first, one node at a time, each one gold as it's visited;
    // n log n draws itself again; chalk dust drifts down the board.
    if (k > 0.5 && k < 1.5) {
      float order = (k - 1.0) / 0.4;
      float since = fract(t * 0.05) * 1.25 - order;
      float here = 1.0 - smoothstep(0.0, 0.034, abs(since));
      float seen = smoothstep(-0.02, 0.02, since);
      col.rgb = mix(col.rgb, vec3(0.918, 0.667, 0.0), max(here, seen * 0.3));
      col.a = mix(col.a, 0.95, here);
      size *= 1.0 + here * 0.6;
    } else if (k > 1.5 && k < 2.5) {
      float drawn = min(1.0, fract(t * 0.06) * 1.4);
      col.a *= 1.0 - smoothstep(drawn - 0.02, drawn, (p.x - 4.9) / 2.8);
    } else if (k > 3.5 && k < 4.5) {
      p.y = mod(p.y + 6.0 - t * (0.12 + r.x * 0.2), 12.0) - 6.0;
      p.x += sin(t * 0.4 + r.y * TAU) * 0.15;
    }
  }
  return p;
}

void main() {
  vec4 r = aRand;
  float t = uTime;

  // Each point leaves at its own moment.
  float m = clamp((uMix - r.x * 0.4) / 0.6, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);

  vec4 ca = aColFrom;
  vec4 cb = aColTo;
  float sa = aSK.x;
  float sb = aSK.z;
  float sta = 0.0;
  float stb = 0.0;
  float sqa = 0.0;
  float sqb = 0.0;
  vec3 a = move(uFrom, position, aSK.y, r, t, ca, sa, sta, sqa);
  vec3 b = move(uTo, aTo, aSK.w, r, t, cb, sb, stb, sqb);

  vec3 p;
  vec4 col;
  if (uReduce > 0.5) {
    // Reduced motion: no flight. One world fades out, the other fades in.
    float second = step(0.5, uMix);
    p = mix(a, b, second);
    col = mix(ca, cb, second);
    col.a *= abs(uMix * 2.0 - 1.0);
    m = second;
  } else {
    p = mix(a, b, m);
    float lift = sin(PI * m) * uSwirl;
    p += lift * vec3(sin(r.y * TAU + t * 0.6) * 2.4, cos(r.z * TAU + t * 0.5) * 1.8 + 0.6, sin(r.w * TAU + t * 0.4) * 2.0);
    col = mix(ca, cb, m);
  }
  float size = mix(sa, sb, m);
  vStreak = mix(sta, stb, m);
  vSquare = mix(sqa, sqb, m);

  p = p * uZoom + uShift;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);

  // Points shy away from the pointer.
  if (uPointerAmt > 0.0) {
    vec4 clip = projectionMatrix * mv;
    vec2 ndc = clip.xy / clip.w;
    vec2 d = (ndc - uPointer) * vec2(uAspect, 1.0);
    float f = exp(-dot(d, d) * 16.0) * uPointerAmt;
    mv.xy += normalize(d + 0.00001) * f * 0.05 * -mv.z;
  }

  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;
  gl_PointSize = clamp(size * uScale / depth, 1.0, 96.0);
  float fogK = mix(uFogFrom, uFogTo, m);
  col.a *= exp(-depth * depth * fogK) * (1.0 - uDim);
  vColor = col;
}
`;

export const pointFragment = /* glsl */ `
uniform float uAdd;
varying vec4 vColor;
varying float vStreak;
varying float vSquare;

void main() {
  vec2 q = gl_PointCoord - 0.5;
  q.x *= 1.0 + vStreak * 5.0;
  float d = length(q) * 2.0;
  float disc = 1.0 - smoothstep(0.55, 1.0, d);
  float square = step(max(abs(q.x), abs(q.y)), 0.42);
  float a = vColor.a * mix(disc, square, vSquare);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor.rgb * a, a * (1.0 - uAdd));
}
`;

// The sky: a vertical gradient that eases from one world's to the next.
export const skyVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const skyFragment = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uBottom;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(mix(uBottom, uTop, vUv.y), 1.0);
}
`;
