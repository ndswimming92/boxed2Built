import { geoMercator, geoPath } from 'd3-geo';
import type { FeatureCollection, Geometry } from 'geojson';
import countiesData from '../data/tennesseeCounties.json';
import type { Town } from '../data/tennesseeTowns';
import type { RoadTrip } from './roadTrip';
import { fitText } from './yearInReviewImage';

/**
 * Draws the road trip map on a canvas at any moment in time. The story, the
 * recap and the video all use it, so the drive looks the same in each.
 */

const NAVY = '#152747';
const GOLD = '#ecb045';
const PAPER = '#fdf3e0';
const LAND = '#f1dfb8';
const BRICK = '#b5402a';
const BODY = 'Inter, system-ui, sans-serif';

const counties = countiesData as unknown as FeatureCollection<Geometry, { name: string }>;

interface Point {
  x: number;
  y: number;
}

interface Leg {
  from: Point;
  bend: Point;
  to: Point;
  start: number;
  seconds: number;
  /** Which way the van faces: 1 for right, -1 for left. */
  facing: 1 | -1;
}

interface Pin {
  at: Point;
  name: string;
  jobs: number;
  arrives: number;
  label: { x: number; y: number; width: number };
}

export interface RoadTripLayout {
  width: number;
  height: number;
  seconds: number;
  land: Path2D;
  countyNames: Array<Point & { name: string }>;
  trees: Point[];
  compass: Point;
  /** Bigger on a bigger map. */
  vanScale: number;
  home: Point;
  legs: Leg[];
  pins: Pin[];
  captions: Array<{ from: number; text: string }>;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const easeInOut = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const backOut = (p: number) => 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2);

const SET_OFF = 0.7;
const STOP_FOR = 0.75;
const PIN_HEIGHT = 34;
/** How far under the town the van parks, at full size, so it does not hide the pin. */
const PARKED_BELOW = 62;
const LABEL_FONT = `700 15px ${BODY}`;
const CAPTION_HEIGHT = 40;

const pointOn = ({ from, bend, to }: Leg, p: number): Point => ({
  x: (1 - p) ** 2 * from.x + 2 * (1 - p) * p * bend.x + p ** 2 * to.x,
  y: (1 - p) ** 2 * from.y + 2 * (1 - p) * p * bend.y + p ** 2 * to.y,
});

/** Long trips drive faster, so a busy year does not take a minute to watch. */
const legSeconds = (legs: number) => Math.min(1.5, Math.max(0.6, 9 / legs));

export function roadTripSeconds(trip: RoadTrip): number {
  const drives = trip.stops.filter((stop, i) => stop.town !== (trip.stops[i - 1]?.town ?? trip.home)).length;
  return SET_OFF + drives * legSeconds(drives) + trip.stops.length * STOP_FOR;
}

const shortDate = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

type Box = [left: number, top: number, right: number, bottom: number];
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

export function layoutRoadTrip(ctx: CanvasRenderingContext2D, trip: RoadTrip, width: number, height: number): RoadTripLayout {
  const towns = [...new Set([trip.home, ...trip.stops.map(stop => stop.town)])];
  const vanScale = Math.min(1.15, Math.max(0.75, height / 500));
  const projection = geoMercator().fitExtent(
    [[width * 0.24, 66], [width * 0.76, height - CAPTION_HEIGHT - PARKED_BELOW * vanScale - 10]],
    { type: 'MultiPoint', coordinates: towns.map(town => [town.longitude, town.latitude]) },
  );
  const place = (town: Town): Point => {
    const [x, y] = projection([town.longitude, town.latitude])!;
    return { x, y };
  };

  // Each drive bows out to the driver's right, so there and back are two roads.
  const drives = trip.stops.filter((stop, i) => stop.town !== (trip.stops[i - 1]?.town ?? trip.home)).length;
  const legs: Leg[] = [];
  const pins: Pin[] = [];
  const captions = [{ from: 0, text: `Setting out from ${trip.home.name}` }];
  let clock = SET_OFF;
  let at = trip.home;
  for (const stop of trip.stops) {
    if (stop.town !== at) {
      const from = place(at);
      const to = place(stop.town);
      const seconds = legSeconds(drives);
      const bend = { x: (from.x + to.x) / 2 - (to.y - from.y) * 0.38, y: (from.y + to.y) / 2 + (to.x - from.x) * 0.38 };
      legs.push({ from, bend, to, start: clock, seconds, facing: bend.x + to.x >= from.x * 2 ? 1 : -1 });
      if (!stop.visit) captions.push({ from: clock, text: 'And home again' });
      clock += seconds;
      at = stop.town;
    }
    if (stop.visit) {
      pins.push({ at: place(stop.town), name: stop.visit.name, jobs: stop.visit.jobs, arrives: clock, label: { x: 0, y: 0, width: 0 } });
      captions.push({ from: clock, text: `${shortDate(stop.visit.first)}: first job in ${stop.visit.name}` });
    }
    clock += STOP_FOR;
  }

  // Names go beside their pin, on whichever side bumps into the least.
  ctx.save();
  ctx.font = LABEL_FONT;
  const taken: Box[] = pins.map(pin => [pin.at.x - 16, pin.at.y - PIN_HEIGHT - 16, pin.at.x + 16, pin.at.y]);
  for (const pin of pins) {
    const w = ctx.measureText(pin.name).width + 16;
    const y = pin.at.y - PIN_HEIGHT;
    const options: Point[] = [
      { x: pin.at.x + 21, y: y - 12 },
      { x: pin.at.x - 21 - w, y: y - 12 },
      { x: pin.at.x - w / 2, y: y - 46 },
      { x: pin.at.x - w / 2, y: pin.at.y + 10 },
    ];
    const cost = ({ x, y: top }: Point) => {
      const box: Box = [x, top, x + w, top + 24];
      const outside = Math.max(0, 8 - x) + Math.max(0, x + w - width + 8) + Math.max(0, 8 - top);
      return outside * 100 + taken.reduce((sum, other) => sum + overlap(box, other), 0);
    };
    const best = options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    pin.label = { ...best, width: w };
    taken.push([best.x, best.y, best.x + w, best.y + 24]);
  }
  ctx.restore();

  const path = geoPath(projection);
  const land = new Path2D(path(counties) ?? undefined);
  const road = legs.flatMap(leg => Array.from({ length: 25 }, (_, i) => pointOn(leg, i / 24)));

  // A corner with no pin or road in it. Not the top left, where the replay button goes.
  const floor = height - CAPTION_HEIGHT;
  const corners: Point[] = [
    { x: width - 36, y: 48 },
    { x: width - 36, y: floor - 32 },
    { x: 36, y: floor - 32 },
  ];
  const roomAt = ({ x, y }: Point) =>
    taken.every(box => overlap([x - 28, y - 40, x + 28, y + 26], box) === 0) && road.every(p => Math.hypot(p.x - x, p.y - y) > 40);
  const compass = corners.find(roomAt) ?? corners[0];
  taken.push([compass.x - 24, compass.y - 36, compass.x + 24, compass.y + 24]);

  // A county's name sits near its middle, or is left off when the road needs the space.
  const countyNames = counties.features.flatMap(county => {
    const name = county.properties.name.toUpperCase();
    const [x, y] = path.centroid(county);
    const spot = [[0, 0], [-70, 0], [70, 0], [0, -34], [0, 34], [-70, 34], [70, 34], [-110, 0], [110, 0]]
      .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
      .find(at =>
        at.x > 50 && at.x < width - 50 && at.y > 24 && at.y < floor - 12 &&
        taken.every(box => overlap([at.x - 42, at.y - 14, at.x + 42, at.y + 6], box) === 0) &&
        road.every(p => Math.abs(p.x - at.x) > 48 || Math.abs(p.y - at.y) > 16));
    return spot ? [{ name, ...spot }] : [];
  });
  taken.push(...countyNames.map(({ x, y }): Box => [x - 36, y - 10, x + 36, y + 4]));

  // Scattered the same way every time, and never on the road.
  const trees: Point[] = [];
  for (let i = 1; i < 160 && trees.length < 26; i += 1) {
    const tree = { x: ((i * 0.754877) % 1) * width, y: ((i * 0.569841) % 1) * (height - CAPTION_HEIGHT) };
    const clear =
      road.every(p => Math.hypot(p.x - tree.x, p.y - tree.y) > 40) &&
      taken.every(([l, t, r, b]) => tree.x < l - 14 || tree.x > r + 14 || tree.y < t - 6 || tree.y > b + 24) &&
      trees.every(p => Math.hypot(p.x - tree.x, p.y - tree.y) > 34);
    if (clear) trees.push(tree);
  }

  return {
    width,
    height,
    seconds: clock,
    land,
    countyNames,
    trees,
    compass,
    vanScale,
    home: place(trip.home),
    legs,
    pins,
    captions,
  };
}

function drawTree(ctx: CanvasRenderingContext2D, { x, y }: Point) {
  ctx.fillStyle = '#8f5c2b';
  ctx.fillRect(x - 1.5, y - 4, 3, 5);
  ctx.fillStyle = 'rgba(17, 98, 94, 0.55)';
  ctx.beginPath();
  ctx.moveTo(x, y - 20);
  ctx.lineTo(x + 7, y - 4);
  ctx.lineTo(x - 7, y - 4);
  ctx.closePath();
  ctx.fill();
}

function drawCompass(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i === 0 ? BRICK : NAVY;
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(4.5, -4.5);
    ctx.lineTo(-4.5, -4.5);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(Math.PI / 2);
  }
  ctx.fillStyle = NAVY;
  ctx.font = `700 11px ${BODY}`;
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -24);
  ctx.restore();
}

function drawHouse(ctx: CanvasRenderingContext2D, { x, y }: Point) {
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 9);
  ctx.lineTo(x - 9, y - 2);
  ctx.lineTo(x, y - 11);
  ctx.lineTo(x + 9, y - 2);
  ctx.lineTo(x + 9, y + 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = BRICK;
  ctx.fillRect(x - 2.5, y + 2, 5, 7);
}

/** The van, seen from the side, with its wheels on the point given. */
function drawVan(ctx: CanvasRenderingContext2D, at: Point, scale: number, facing: 1 | -1, driven: number, moving: boolean, logo: CanvasImageSource) {
  const bounce = moving ? Math.abs(Math.sin(driven * 0.22)) * 2 : 0;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(21, 39, 71, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 32, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(facing, 1);
  if (moving) {
    // Dust off the back wheel.
    for (let i = 0; i < 3; i += 1) {
      const age = (driven * 0.03 + i / 3) % 1;
      ctx.fillStyle = `rgba(143, 92, 43, ${0.35 * (1 - age)})`;
      ctx.beginPath();
      ctx.arc(-32 - age * 20, -3 - age * 7, 2 + age * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.translate(0, -bounce);
  // Boxes on the roof.
  for (const [x, w, h] of [[-24, 17, 13], [-5, 13, 10]]) {
    ctx.fillStyle = '#d19a5e';
    ctx.fillRect(x, -46 - h, w, h);
    ctx.fillStyle = 'rgba(255, 249, 236, 0.85)';
    ctx.fillRect(x + w / 2 - 1.5, -46 - h, 3, h * 0.5);
    ctx.strokeStyle = 'rgba(43, 26, 11, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, -46 - h, w, h);
  }
  // Body, sloping down to the bonnet.
  ctx.beginPath();
  ctx.moveTo(-31, -7);
  ctx.lineTo(-31, -42);
  ctx.quadraticCurveTo(-31, -46, -27, -46);
  ctx.lineTo(12, -46);
  ctx.quadraticCurveTo(17, -46, 20, -41);
  ctx.lineTo(26, -28);
  ctx.lineTo(32, -25);
  ctx.quadraticCurveTo(35, -23, 35, -19);
  ctx.lineTo(35, -7);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = NAVY;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.fillRect(-30, -13, 64, 5);
  ctx.fillStyle = '#9fc4d8';
  ctx.beginPath();
  ctx.moveTo(10, -41);
  ctx.lineTo(15, -41);
  ctx.lineTo(22, -27);
  ctx.lineTo(10, -27);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f7c948';
  ctx.fillRect(32, -21, 3, 5);
  ctx.restore();

  // Never mirrored, or the lettering would read backwards.
  ctx.drawImage(logo, -11 * facing - 14, -43 - bounce, 28, 28);

  for (const x of [-17, 20]) {
    ctx.save();
    ctx.translate(x * facing, -6);
    ctx.rotate((driven / 7) * facing);
    ctx.fillStyle = '#22262e';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfd6e0';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22262e';
    ctx.fillRect(-3.4, -0.7, 6.8, 1.4);
    ctx.restore();
  }
  ctx.restore();
}

function drawPin(ctx: CanvasRenderingContext2D, pin: Pin, time: number) {
  const age = time - pin.arrives;
  if (age < 0) return;
  const { x, y } = pin.at;
  if (age < 0.9) {
    ctx.strokeStyle = `rgba(181, 64, 42, ${0.7 * (1 - age / 0.9)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, 10 + age * 50, (10 + age * 50) * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const landed = clamp01(age / 0.45);
  ctx.save();
  ctx.globalAlpha = clamp01(age / 0.12);
  ctx.translate(x, y - 70 * (1 - backOut(landed)));
  ctx.fillStyle = BRICK;
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-5, -12, -16, -20, -16, -PIN_HEIGHT);
  ctx.arc(0, -PIN_HEIGHT, 16, Math.PI, 0);
  ctx.bezierCurveTo(16, -20, 5, -12, 0, 0);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${pin.jobs > 99 ? 12 : 16}px ${BODY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(pin.jobs), 0, -PIN_HEIGHT + 1);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = clamp01((age - 0.25) / 0.25);
  ctx.fillStyle = NAVY;
  ctx.beginPath();
  ctx.roundRect(pin.label.x, pin.label.y, pin.label.width, 24, 6);
  ctx.fill();
  ctx.fillStyle = PAPER;
  ctx.font = LABEL_FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(pin.name, pin.label.x + 8, pin.label.y + 12.5);
  ctx.restore();
}

/** Draws the whole map as it looks `time` seconds into the drive. */
export function drawRoadTrip(ctx: CanvasRenderingContext2D, map: RoadTripLayout, time: number, logo: CanvasImageSource): void {
  const { width, height } = map;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 18);
  ctx.clip();
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#cfe3e2';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = LAND;
  ctx.fill(map.land);
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = 'rgba(21, 39, 71, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke(map.land);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(21, 39, 71, 0.4)';
  ctx.font = `600 11px ${BODY}`;
  ctx.textAlign = 'center';
  for (const county of map.countyNames) ctx.fillText(county.name, county.x, county.y);
  for (const tree of map.trees) drawTree(ctx, tree);
  drawCompass(ctx, map.compass.x, map.compass.y);

  // The road appears as it is driven.
  let van = map.home;
  let facing: 1 | -1 = map.legs[0].facing;
  let driven = 0;
  let moving = false;
  let parked = 1;
  const road = new Path2D();
  for (const leg of map.legs) {
    if (time < leg.start) break;
    const share = clamp01((time - leg.start) / leg.seconds);
    const reached = easeInOut(share);
    road.moveTo(leg.from.x, leg.from.y);
    let last = leg.from;
    for (let i = 1; i <= 36; i += 1) {
      const point = pointOn(leg, (i / 36) * reached);
      driven += Math.hypot(point.x - last.x, point.y - last.y);
      road.lineTo(point.x, point.y);
      last = point;
    }
    van = last;
    facing = leg.facing;
    moving = share < 1;
    // Pulls in below the town, so it does not hide the pin.
    parked = Math.max(1 - share / 0.25, (share - 0.75) / 0.25, 0);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [color, lineWidth] of [['#ffffff', 12], ['#5b6476', 8.5]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.stroke(road);
  }
  ctx.strokeStyle = '#f7c948';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 7]);
  ctx.stroke(road);
  ctx.setLineDash([]);

  drawHouse(ctx, map.home);
  // Back to front, so a pin further down the map overlaps the one behind it.
  for (const pin of [...map.pins].sort((a, b) => a.at.y - b.at.y)) drawPin(ctx, pin, time);
  drawVan(ctx, { x: van.x, y: van.y + parked * PARKED_BELOW * map.vanScale }, map.vanScale, facing, driven, moving, logo);

  const caption = map.captions.reduce((shown, next) => (time >= next.from ? next : shown));
  const fade = clamp01((time - caption.from) / 0.25);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, height - CAPTION_HEIGHT, width, CAPTION_HEIGHT);
  ctx.globalAlpha = fade;
  ctx.fillStyle = GOLD;
  ctx.textAlign = 'center';
  fitText(ctx, caption.text, width / 2, height - CAPTION_HEIGHT / 2 + 6 + (1 - fade) * 8, width - 28, 16, size => `700 ${size}px ${BODY}`);
  ctx.restore();
}
