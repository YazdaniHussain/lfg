import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Line, Path, Polygon } from "react-native-svg";

import { colors } from "@/constants/theme";

// The loading screen: one ball climbs the screen through three sports.
//   Bottom left: the ball is bowled in, the batsman lofts it up ->
//   right side: it turns into a football, a footballer volleys it higher ->
//   top: it turns into a shuttlecock, a badminton player jumps and smashes it ->
//   it lands in the centre and LFG bursts out.
//
// Smoothness: one shared value t (0 -> 1) runs on the UI thread (Reanimated),
// and every part (each arm, leg, the bat, the ball) is a small View whose
// rotation/position is worked out from t there. React never re-renders
// during the animation, so it stays at the phone's full frame rate.

const DURATION_MS = 3800;
// Drawn in the app's theme (the chosen app icon), from the very first frame.
const LIME = colors.accent;
const DARK = colors.background;

// Moments on the timeline (0..1).
const T_BOWL = 0.05; // ball enters from the right
const T_BOUNCE = 0.15; // pitches in front of the batsman
const T_HIT = 0.22; // bat hits it
const T_KICK = 0.44; // footballer volleys it
const T_SMASH = 0.64; // racket smashes it
const T_LAND = 0.71; // lands in the centre -> LFG

// Body proportions, as fractions of a player's height.
const HEAD_Y = 0.11;
const HEAD_R = 0.085;
const SHOULDER = 0.25;
const HIP = 0.56;
const ARM1 = 0.17; // upper arm
const ARM2 = 0.16; // forearm
const LEG1 = 0.22; // thigh
const LEG2 = 0.22; // shin
const TH = 0.055; // limb thickness
const PROP_REACH = 0.29; // from the hand to the bat's sweet spot / racket head

// ---------- poses ----------
// A track = keyframes [time, value, easing?]. Angles in degrees:
// 0 = limb hangs straight down, +90 = points backwards, -90 = forwards
// (every player is drawn facing right; the footballer is mirrored).
// Easing into a key: IN = speeding up into it (a strike), OUT = slowing
// down after it (follow-through), none = smooth both ends.
const IN = 1;
const OUT = 2;

// ---------- small maths helpers ----------
// Worklets (they also run on the UI thread). Order matters: a worklet
// captures the helpers it calls when it is defined, so each one comes
// after the helpers it uses.

// How far t is through [a, b], as 0..1.
function seg(t: number, a: number, b: number) {
  "worklet";
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}
function easeInOut(x: number) {
  "worklet";
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}
function easeOut(x: number) {
  "worklet";
  return 1 - (1 - x) ** 3;
}
// 0 -> 1 -> 0 across [a, b]
function bump(t: number, a: number, b: number) {
  "worklet";
  return Math.sin(seg(t, a, b) * Math.PI);
}
function lerp(p: Pt, q: Pt, k: number): Pt {
  "worklet";
  return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
}
// A point on a curve from p, pulled towards c, ending at q.
function quad(p: Pt, c: Pt, q: Pt, k: number): Pt {
  "worklet";
  return lerp(lerp(p, c, k), lerp(c, q, k), k);
}
// The value of a keyframe track at time t.
function track(t: number, keys: Track): number {
  "worklet";
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (t <= b[0]) {
      const a = keys[i - 1];
      const x = (t - a[0]) / (b[0] - a[0]);
      const mode = b.length > 2 ? b[2] : 0;
      const e = mode === IN ? x * x : mode === OUT ? 1 - (1 - x) * (1 - x) : easeInOut(x);
      return a[1] + (b[1] - a[1]) * e;
    }
  }
  return keys[keys.length - 1][1];
}
type Track = readonly (readonly number[])[];
type Part = "arm" | "arm2" | "leg" | "leg2";
type PoseTable = {
  lean: Track; // upper body tilt (+ = forwards)
  lift: Track; // jump, in player heights (- = up)
  prop: Track; // bat / racket angle at the wrist
} & Record<Part, readonly [Track, Track]>; // [upper, lower] angles

const shift = (track: Track, d: number): Track => track.map(([t, v, m]) => [t, v + d, m ?? 0]);

// Batsman: bat up (backlift), swings down through the ball, follows over the shoulder.
const BAT_ARM_U: Track = [[0, 25], [0.11, 30], [0.18, 140], [T_HIT, -25, IN], [0.28, -150, OUT], [0.4, -140]];
const BAT_ARM_L: Track = [[0, 15], [0.11, 15], [0.18, 20], [T_HIT, 0, IN], [0.28, -40, OUT], [0.4, -30]];
const BATSMAN: PoseTable = {
  lean: [[0, 6], [0.18, 2], [T_HIT, 16, IN], [0.3, 8, OUT]],
  lift: [[0, 0]],
  prop: [[0, -25], [0.11, -25], [0.18, 10], [T_HIT, 0, IN], [0.28, -50, OUT], [0.4, -40]],
  arm: [BAT_ARM_U, BAT_ARM_L],
  arm2: [shift(BAT_ARM_U, 8), shift(BAT_ARM_L, -10)], // both hands on the bat
  leg: [[[0, -20], [T_HIT, -26], [0.34, -20]], [[0, 4]]],
  leg2: [[[0, 18]], [[0, -4]]],
};

// Footballer: winds the leg back, hops and volleys, arms out for balance.
const FOOTBALLER: PoseTable = {
  lean: [[0.18, 0], [0.36, -6], [0.46, -16], [0.6, -4]],
  lift: [[0.36, 0], [T_KICK, -0.06], [0.54, 0]],
  prop: [[0, 0]],
  arm: [[[0.18, 20], [0.36, -70], [0.46, 80], [0.6, 25]], [[0, -20]]],
  arm2: [[[0.18, -20], [0.36, 60], [0.46, -90], [0.6, -20]], [[0, 20]]],
  leg: [
    [[0.18, 5], [0.36, 55], [T_KICK, -35, IN], [0.52, -115, OUT], [0.62, -20]],
    [[0.18, 5], [0.36, 85], [T_KICK, 10, IN], [0.52, -5, OUT], [0.62, 8]],
  ],
  leg2: [[[0.18, 10], [T_KICK, 14], [0.6, 8]], [[0, -6]]],
};

// Badminton: jumps, racket drops behind the back, whips over the top.
const BADMINTON: PoseTable = {
  lean: [[0.46, 0], [0.58, -10], [T_SMASH, 10, IN], [0.74, 4, OUT]],
  lift: [[0.48, 0], [0.6, -0.24], [0.68, -0.2], [0.78, 0]],
  prop: [[0.4, 10], [0.56, 20], [T_SMASH, -10, IN], [0.72, 0, OUT]],
  arm: [
    [[0.4, 40], [0.56, 170], [T_SMASH, 215, IN], [0.72, 330, OUT]],
    [[0.4, 20], [0.56, -150], [T_SMASH, -5, IN], [0.72, 10, OUT]],
  ],
  arm2: [[[0.4, -30], [0.56, -150], [T_SMASH, -120], [0.72, -20]], [[0, 0]]], // points at the shuttle
  leg: [[[0.46, -8], [0.6, -45], [0.72, -10]], [[0.46, 8], [0.6, 75], [0.72, 10]]],
  leg2: [[[0.46, 10], [0.6, 25], [0.72, 10]], [[0.46, 4], [0.6, 55], [0.72, 8]]],
};

// When each player is on screen (fade in, stay, fade out).
const SHOW_BATSMAN: Track = [[0, 0], [0.04, 1], [0.36, 1], [0.46, 0]];
const SHOW_FOOTBALLER: Track = [[0.16, 0], [0.26, 1], [0.54, 1], [0.64, 0]];
const SHOW_BADMINTON: Track = [[0.38, 0], [0.48, 1], [0.7, 1], [0.78, 0]];

type Pt = { x: number; y: number };
type Spec = { x: number; y: number; facing: 1 | -1; table: PoseTable; show: Track }; // x, y = feet
type BallPath = { start: Pt; bounce: Pt; hit: Pt; kick: Pt; smash: Pt; land: Pt; c1: Pt; c2: Pt; c3: Pt; c4: Pt };

type Props = {
  onFinished: () => void; // the animation reached the end (or was skipped)
};

export function IntroSplash({ onFinished }: Props) {
  const t = useSharedValue(0);
  const done = useRef(false);

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    onFinished();
  }, [onFinished]);

  useEffect(() => {
    t.set(withTiming(1, { duration: DURATION_MS, easing: Easing.linear }));
    // Finish on a plain timer, so the intro can never hide the app even if
    // the device pauses animations (e.g. a background browser tab).
    const timer = setTimeout(finish, DURATION_MS + 100);
    return () => clearTimeout(timer);
  }, [t, finish]);

  return (
    <Pressable style={styles.screen} onPress={finish} accessibilityLabel="Skip intro">
      <IntroFrame t={t} />
    </Pressable>
  );
}

// The whole scene, driven by t.
export function IntroFrame({ t }: { t: SharedValue<number> }) {
  const { width, height } = useWindowDimensions();
  const scene = useMemo(() => buildScene(width, height), [width, height]);
  const { sw, fh, bat, foot, bad, path } = scene;
  const th = fh * TH;

  return (
    <View style={[styles.stage, { width: sw, left: (width - sw) / 2 }]}>
      {/* Cricket ground: a faint line + stumps behind the batsman */}
      <Shown t={t} show={SHOW_BATSMAN}>
        <View style={[styles.line, { left: 0, width: sw, top: bat.y, height: 2, opacity: 0.25 }]} />
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[styles.line, { left: bat.x - fh * 0.36 + i * fh * 0.05, top: bat.y - fh * 0.4, width: th * 0.5, height: fh * 0.4 }]}
          />
        ))}
        <View style={[styles.line, { left: bat.x - fh * 0.38, top: bat.y - fh * 0.43, width: fh * 0.14, height: th * 0.45 }]} />
      </Shown>
      {/* Little "ground" dashes under the other two */}
      <Shown t={t} show={SHOW_FOOTBALLER}>
        <View style={[styles.line, { left: foot.x - fh * 0.4, width: fh * 0.8, top: foot.y, height: 2, opacity: 0.3 }]} />
      </Shown>
      <Shown t={t} show={SHOW_BADMINTON}>
        <View style={[styles.line, { left: bad.x - fh * 0.4, width: fh * 0.8, top: bad.y, height: 2, opacity: 0.3 }]} />
      </Shown>

      <Figure t={t} fh={fh} spec={bat} prop="bat" />
      <Figure t={t} fh={fh} spec={foot} prop={null} />
      <Figure t={t} fh={fh} spec={bad} prop="racket" />

      {/* Glowing trail behind the ball */}
      {[1, 2, 3, 4, 5, 6, 7].map((k) => (
        <TrailDot key={k} t={t} path={path} k={k} fh={fh} />
      ))}

      {/* A ring flashes out at every hit */}
      <Flash t={t} at={T_HIT} x={path.hit.x} y={path.hit.y} size={fh * 0.6} dur={0.07} />
      <Flash t={t} at={T_KICK} x={path.kick.x} y={path.kick.y} size={fh * 0.6} dur={0.07} />
      <Flash t={t} at={T_SMASH} x={path.smash.x} y={path.smash.y} size={fh * 0.6} dur={0.07} />

      <Ball t={t} path={path} fh={fh} />

      <Finale t={t} sw={sw} fh={fh} at={path.land} />
    </View>
  );
}

// Where everyone stands, and the ball's path between the real contact points.
function buildScene(width: number, height: number) {
  const sw = Math.min(width, height * 0.62); // stays phone-shaped on wide screens
  const fh = Math.min(sw * 0.36, height * 0.17); // a player's height
  const bat: Spec = { x: sw * 0.22, y: height * 0.84, facing: 1, table: BATSMAN, show: SHOW_BATSMAN };
  const foot: Spec = { x: sw * 0.76, y: height * 0.6, facing: -1, table: FOOTBALLER, show: SHOW_FOOTBALLER };
  const bad: Spec = { x: sw * 0.24, y: height * 0.36, facing: 1, table: BADMINTON, show: SHOW_BADMINTON };

  // The ball meets exactly where the bat / foot / racket is at that moment.
  const hit = reach(bat, fh, T_HIT, "arm", PROP_REACH);
  const kick = reach(foot, fh, T_KICK, "leg", 0);
  const smash = reach(bad, fh, T_SMASH, "arm", PROP_REACH);
  const land = { x: sw * 0.5, y: height * 0.47 };
  const start = { x: sw + fh * 0.15, y: bat.y - fh * 0.55 };
  const bounce = { x: sw * 0.62, y: bat.y - fh * 0.03 };

  const path: BallPath = {
    start,
    bounce,
    hit,
    kick,
    smash,
    land,
    c1: { x: (start.x + bounce.x) / 2, y: start.y }, // dips to the bounce
    c2: { x: (bounce.x + hit.x) / 2, y: Math.min(bounce.y, hit.y) - fh * 0.15 }, // rises off the pitch
    c3: { x: hit.x * 0.6 + kick.x * 0.4, y: Math.min(hit.y, kick.y) - height * 0.25 }, // lofted high
    c4: { x: kick.x * 0.5 + smash.x * 0.5 + sw * 0.12, y: Math.max(height * 0.02, smash.y - height * 0.05) }, // volleyed higher
  };
  return { sw, fh, bat, foot, bad, path };
}

// Where a hand-held thing (or a foot) is at time t: walks down the limb's
// angles exactly the way the Views are drawn (same maths as the screen).
function reach(spec: Spec, fh: number, t: number, part: "arm" | "leg", extra: number): Pt {
  const p = spec.table;
  const isArm = part === "arm";
  let x = 0.5;
  let y = isArm ? SHOULDER : HIP;
  let a = track(t, p[part][0]);
  x -= Math.sin(rad(a)) * (isArm ? ARM1 : LEG1);
  y += Math.cos(rad(a)) * (isArm ? ARM1 : LEG1);
  a += track(t, p[part][1]);
  x -= Math.sin(rad(a)) * (isArm ? ARM2 : LEG2);
  y += Math.cos(rad(a)) * (isArm ? ARM2 : LEG2);
  if (isArm) {
    a += track(t, p.prop);
    x -= Math.sin(rad(a)) * extra;
    y += Math.cos(rad(a)) * extra;
    // the upper body leans around the hip
    const l = rad(track(t, p.lean));
    const dx = x - 0.5;
    const dy = y - HIP;
    x = 0.5 + dx * Math.cos(l) - dy * Math.sin(l);
    y = HIP + dx * Math.sin(l) + dy * Math.cos(l);
  }
  const lift = track(t, p.lift);
  return { x: spec.x + (x - 0.5) * spec.facing * fh, y: spec.y - fh + (y + lift) * fh };
}

// ---------- the players ----------

function Figure({ t, fh, spec, prop }: { t: SharedValue<number>; fh: number; spec: Spec; prop: "bat" | "racket" | null }) {
  const th = fh * TH;
  const whole = useAnimatedStyle(() => {
    const o = track(t.value, spec.show);
    return {
      opacity: o,
      // jump + rise in gently while fading in; mirrored if facing left
      transform: [{ translateY: track(t.value, spec.table.lift) * fh + (1 - o) * fh * 0.08 }, { scaleX: spec.facing }],
    };
  });
  const lean = useAnimatedStyle(() => ({ transform: [{ rotate: `${track(t.value, spec.table.lean)}deg` }] }));

  const limb = { t, table: spec.table, th, x: fh * 0.5 };
  return (
    <Animated.View style={[styles.abs, { left: spec.x - fh / 2, top: spec.y - fh, width: fh, height: fh }, whole]}>
      <Limb {...limb} part="leg2" y={HIP * fh} len1={LEG1 * fh} len2={LEG2 * fh} dim />
      <Limb {...limb} part="leg" y={HIP * fh} len1={LEG1 * fh} len2={LEG2 * fh} />
      {/* Upper body leans around the hip */}
      <Animated.View style={[styles.fill, { transformOrigin: `50% ${HIP * 100}%` }, lean]}>
        <Limb {...limb} part="arm2" y={SHOULDER * fh} len1={ARM1 * fh} len2={ARM2 * fh} dim />
        <View
          style={[styles.line, { left: fh * 0.5 - th / 2, top: SHOULDER * fh - th / 2, width: th, height: (HIP - SHOULDER) * fh + th, borderRadius: th / 2 }]}
        />
        <View
          style={[styles.line, { left: fh * (0.5 - HEAD_R), top: fh * (HEAD_Y - HEAD_R), width: fh * HEAD_R * 2, height: fh * HEAD_R * 2, borderRadius: fh }]}
        />
        <Limb {...limb} part="arm" y={SHOULDER * fh} len1={ARM1 * fh} len2={ARM2 * fh} prop={prop} fh={fh} />
      </Animated.View>
    </Animated.View>
  );
}

// An arm or leg: two rounded bars, the lower one hinged to the end of the
// upper one (so it follows it, like a real elbow / knee), plus an optional
// bat or racket hinged at the hand.
function Limb(props: {
  t: SharedValue<number>;
  table: PoseTable;
  part: Part;
  x: number;
  y: number;
  len1: number;
  len2: number;
  th: number;
  dim?: boolean;
  prop?: "bat" | "racket" | null;
  fh?: number;
}) {
  const { t, table, part, x, y, len1, len2, th, dim, prop, fh = 0 } = props;
  const upper = useAnimatedStyle(() => ({ transform: [{ rotate: `${track(t.value, table[part][0])}deg` }] }));
  const lower = useAnimatedStyle(() => ({ transform: [{ rotate: `${track(t.value, table[part][1])}deg` }] }));
  const wrist = useAnimatedStyle(() => ({ transform: [{ rotate: `${track(t.value, table.prop)}deg` }] }));
  const hinge = { width: th, borderRadius: th / 2, transformOrigin: `${th / 2}px ${th / 2}px` };

  return (
    <Animated.View style={[styles.line, hinge, { left: x - th / 2, top: y - th / 2, height: len1 + th, opacity: dim ? 0.5 : 1 }, upper]}>
      <Animated.View style={[styles.line, hinge, { left: 0, top: len1, height: len2 + th }, lower]}>
        {prop ? (
          <Animated.View style={[styles.abs, hinge, { left: 0, top: len2, height: th }, wrist]}>
            {prop === "bat" ? <Bat fh={fh} th={th} /> : <Racket fh={fh} th={th} />}
          </Animated.View>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

function Bat({ fh, th }: { fh: number; th: number }) {
  const handle = fh * 0.09;
  const blade = fh * 0.33;
  const bw = fh * 0.075;
  return (
    <>
      <View style={[styles.line, { left: th / 2 - th * 0.3, top: th / 2, width: th * 0.6, height: handle }]} />
      <View style={[styles.line, { left: th / 2 - bw / 2, top: th / 2 + handle, width: bw, height: blade, borderRadius: bw * 0.35 }]} />
    </>
  );
}

function Racket({ fh, th }: { fh: number; th: number }) {
  const shaft = fh * 0.185;
  const w = fh * 0.15;
  const h = fh * 0.21;
  return (
    <>
      <View style={[styles.line, { left: th / 2 - th * 0.25, top: th / 2, width: th * 0.5, height: shaft }]} />
      <View
        style={[
          styles.abs,
          styles.racketHead,
          { left: th / 2 - w / 2, top: th / 2 + shaft, width: w, height: h, borderRadius: w / 2, borderWidth: th * 0.55 },
        ]}
      />
    </>
  );
}

// ---------- the ball ----------

function ballAt(p: BallPath, t: number): Pt {
  "worklet";
  if (t < T_BOUNCE) return quad(p.start, p.c1, p.bounce, seg(t, T_BOWL, T_BOUNCE));
  if (t < T_HIT) return quad(p.bounce, p.c2, p.hit, seg(t, T_BOUNCE, T_HIT));
  if (t < T_KICK) return quad(p.hit, p.c3, p.kick, seg(t, T_HIT, T_KICK));
  if (t < T_SMASH) return quad(p.kick, p.c4, p.smash, seg(t, T_KICK, T_SMASH));
  const k = seg(t, T_SMASH, T_LAND);
  return lerp(p.smash, p.land, k * k); // smashed: speeds up into the ground
}

function Ball({ t, path, fh }: { t: SharedValue<number>; path: BallPath; fh: number }) {
  const box = fh * 0.3;
  const outer = useAnimatedStyle(() => {
    const p = ballAt(path, t.value);
    // a little "pop" each time it changes into the next sport's ball
    const pop = 1 + 0.4 * bump(t.value, 0.31, 0.37) + 0.4 * bump(t.value, 0.53, 0.59);
    const o = t.value < T_BOWL ? 0 : 1 - seg(t.value, T_LAND - 0.004, T_LAND + 0.012);
    return { opacity: o, transform: [{ translateX: p.x - box / 2 }, { translateY: p.y - box / 2 }, { scale: pop }] };
  });
  const cricket = useAnimatedStyle(() => ({
    opacity: 1 - seg(t.value, 0.32, 0.35),
    transform: [{ rotate: `${t.value * 1400}deg` }],
  }));
  const football = useAnimatedStyle(() => ({
    opacity: seg(t.value, 0.32, 0.35) * (1 - seg(t.value, 0.54, 0.57)),
    transform: [{ rotate: `${t.value * 1100}deg` }],
  }));
  // The shuttle always flies cork-first: point it along its direction of travel.
  const shuttle = useAnimatedStyle(() => {
    const a = ballAt(path, t.value);
    const b = ballAt(path, t.value + 0.003);
    return {
      opacity: seg(t.value, 0.54, 0.57),
      transform: [{ rotate: `${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI}deg` }],
    };
  });

  const layer = [styles.abs, { left: 0, top: 0, width: box, height: box }];
  return (
    <Animated.View style={[styles.abs, { left: 0, top: 0, width: box, height: box }, outer]}>
      <Animated.View style={[layer, cricket]}>
        <Svg width={box} height={box} viewBox="-24 -24 48 48">
          <Circle r={9} fill={LIME} />
          <Path d="M -6 -6 Q 0 0 -6 6" stroke={DARK} strokeWidth={1.6} fill="none" />
          <Path d="M 6 -6 Q 0 0 6 6" stroke={DARK} strokeWidth={1.6} fill="none" />
        </Svg>
      </Animated.View>
      <Animated.View style={[layer, football]}>
        <Svg width={box} height={box} viewBox="-24 -24 48 48">
          <Circle r={13} fill={DARK} stroke={LIME} strokeWidth={2.5} />
          <Polygon points={pentagon(5.5)} fill={LIME} />
          {[0, 72, 144, 216, 288].map((a) => (
            <Line
              key={a}
              x1={Math.cos(rad(a - 90)) * 5.5}
              y1={Math.sin(rad(a - 90)) * 5.5}
              x2={Math.cos(rad(a - 90)) * 12}
              y2={Math.sin(rad(a - 90)) * 12}
              stroke={LIME}
              strokeWidth={1.6}
            />
          ))}
        </Svg>
      </Animated.View>
      <Animated.View style={[layer, shuttle]}>
        {/* Drawn pointing right: cork on the right, feathers fanning out to the left */}
        <Svg width={box} height={box} viewBox="-24 -24 48 48">
          <Circle cx={9} cy={0} r={5.5} fill={LIME} />
          <Path d="M 6 -3 L -12 -11 M 5 0 L -14 0 M 6 3 L -12 11" stroke={LIME} strokeWidth={2} strokeLinecap="round" />
          <Path d="M -12 -11 Q -17 0 -12 11" stroke={LIME} strokeWidth={2} fill="none" />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

function TrailDot({ t, path, k, fh }: { t: SharedValue<number>; path: BallPath; k: number; fh: number }) {
  const size = fh * (0.075 - k * 0.007);
  const style = useAnimatedStyle(() => {
    const at = t.value - k * 0.007; // where the ball was a moment ago
    const visible = at > T_BOWL && t.value < T_LAND;
    const p = ballAt(path, Math.max(at, 0));
    return {
      opacity: visible ? 0.34 - k * 0.04 : 0,
      transform: [{ translateX: p.x - size / 2 }, { translateY: p.y - size / 2 }],
    };
  });
  return <Animated.View style={[styles.line, { left: 0, top: 0, width: size, height: size, borderRadius: size }, style]} />;
}

// A lime ring that grows and fades from (x, y), starting at time `at`.
function Flash({ t, at, x, y, size, dur }: { t: SharedValue<number>; at: number; x: number; y: number; size: number; dur: number }) {
  const style = useAnimatedStyle(() => {
    const k = seg(t.value, at, at + dur);
    return {
      opacity: k > 0 && k < 1 ? 1 - k : 0,
      transform: [{ scale: 0.15 + 0.85 * easeOut(k) }],
    };
  });
  return (
    <Animated.View
      style={[styles.abs, styles.ring, { left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: size / 2 }, style]}
    />
  );
}

// ---------- the finale ----------

function Finale({ t, sw, fh, at }: { t: SharedValue<number>; sw: number; fh: number; at: Pt }) {
  const fontSize = Math.min(sw * 0.26, 120);
  const subtitle = useAnimatedStyle(() => ({
    opacity: seg(t.value, T_LAND + 0.14, T_LAND + 0.24),
    transform: [{ translateY: 10 * (1 - easeOut(seg(t.value, T_LAND + 0.14, T_LAND + 0.24))) }],
  }));
  return (
    <>
      <Flash t={t} at={T_LAND} x={at.x} y={at.y} size={fh * 0.9} dur={0.06} />
      <Flash t={t} at={T_LAND} x={at.x} y={at.y} size={sw * 1.1} dur={0.26} />
      <Flash t={t} at={T_LAND + 0.05} x={at.x} y={at.y} size={sw * 1.1} dur={0.26} />
      <View style={[styles.abs, styles.center, { left: 0, width: sw, top: at.y - fontSize, height: fontSize * 2 }]}>
        <View style={styles.row}>
          {["L", "F", "G"].map((ch, i) => (
            <Letter key={ch} t={t} ch={ch} i={i} fontSize={fontSize} />
          ))}
        </View>
        <Animated.View style={subtitle}>
          <Text style={styles.subtitle}>LOOKING FOR GAME</Text>
        </Animated.View>
      </View>
    </>
  );
}

// Each letter of LFG rises and grows in, one after another.
function Letter({ t, ch, i, fontSize }: { t: SharedValue<number>; ch: string; i: number; fontSize: number }) {
  const style = useAnimatedStyle(() => {
    const k = seg(t.value, T_LAND + 0.01 + i * 0.035, T_LAND + 0.13 + i * 0.035);
    const e = easeOut(k);
    return { opacity: k, transform: [{ translateY: fontSize * 0.35 * (1 - e) }, { scale: 0.6 + 0.4 * e }] };
  });
  return (
    <Animated.View style={style}>
      <Text style={[styles.letter, { fontSize, lineHeight: fontSize * 1.1 }]}>{ch}</Text>
    </Animated.View>
  );
}

// ---------- small pieces ----------

// Shows its children with the given fade-in / fade-out track.
function Shown({ t, show, children }: { t: SharedValue<number>; show: Track; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: track(t.value, show) }));
  return <Animated.View style={[styles.fill, style]}>{children}</Animated.View>;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
function pentagon(r: number) {
  return [0, 72, 144, 216, 288].map((a) => `${Math.cos(rad(a - 90)) * r},${Math.sin(rad(a - 90)) * r}`).join(" ");
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: DARK,
  },
  stage: {
    position: "absolute",
    top: 0,
    bottom: 0,
  },
  abs: {
    position: "absolute",
  },
  fill: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  line: {
    position: "absolute",
    backgroundColor: LIME,
  },
  racketHead: {
    borderColor: LIME,
    backgroundColor: "transparent", // the strings
  },
  ring: {
    borderColor: LIME,
    borderWidth: 2.5,
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    gap: 4,
  },
  letter: {
    color: LIME,
    fontWeight: "900",
    textShadowColor: colors.accent,
    textShadowRadius: 18,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 4,
    marginTop: 4,
  },
});
