// Pickup and return inspections — what DelhiDrive staff record about a car's
// condition when it is handed over and when it comes back.
//
// Only staff record or change an inspection. The customer sees it, read-only,
// on their booking. The database enforces that too (supabase-booking-rules.sql,
// section 8), so it holds for the app as well as the website.
//
// The items and their wording follow the DelhiDrive app's inspection screen.

export const INSPECTION_PHASES = ['pickup', 'return'];

export const PHASE_LABEL = {
  pickup: 'Pre-pickup inspection',
  return: 'Return inspection',
};

/** Four sides of the car. */
export const INSPECTION_SIDES = [
  {
    id: 'front',
    label: 'Front',
    hint: 'Stand about 2 metres back. Bumper, both headlights and the number plate in frame.',
  },
  { id: 'rear', label: 'Rear', hint: 'Boot, tail lights and the rear number plate.' },
  { id: 'left', label: 'Left', hint: 'Full side profile from the kerb side, both wheels visible.' },
  { id: 'right', label: 'Right', hint: 'Full side profile — both doors, both wheels and the mirror.' },
];

/** Close-ups, every one required. */
export const INSPECTION_CLOSE_UPS = [
  {
    id: 'odometer',
    label: 'Odometer',
    hint: 'Ignition on, whole cluster in frame. The reading must be legible — this is what every km charge is calculated from.',
  },
  {
    id: 'spare',
    label: 'Spare wheel (stepney)',
    hint: 'Lift the boot floor. Show the spare seated in its well, with enough of the tyre visible to judge its condition.',
  },
  {
    id: 'toolkit',
    label: 'Tool kit and jack',
    hint: 'Jack, wheel spanner and the tool pouch laid out together so the count is obvious.',
  },
  {
    id: 'renter',
    label: 'Customer with the car and number plate',
    hint: 'The renter standing beside the car with the number plate readable in the SAME frame — one photo, not two. It is what ties this person to this vehicle at this moment.',
  },
];

/** The walk-around video. A two-second clip is not a lap of the car. */
export const WALKAROUND = {
  minSeconds: 10,
  maxSeconds: 60,
  hint: 'One continuous lap of the car, roof to sills. Narrate anything you find. Up to 60 seconds.',
};

export const MAX_DAMAGE_PHOTOS = 8;

export const INSPECTION_CHECKLIST = [
  'Front bumper and grille free of damage',
  'Rear bumper and boot lid intact',
  'All four alloy wheels unscratched',
  'Windscreen and windows crack-free',
  'Headlamps and tail lamps working',
  'Interior clean, no stains or tears',
  'Spare wheel, jack and toolkit present',
  'Documents folder and FASTag in glovebox',
];

/** Inspections filed before this change kept a dashboard photo with the sides. */
const LEGACY_SIDES = [{ id: 'dashboard', label: 'Dashboard' }];

/** Photos every inspection must have: four sides and four close-ups. */
export const REQUIRED_SHOTS = INSPECTION_SIDES.length + INSPECTION_CLOSE_UPS.length;

/**
 * What is still missing before staff can file an inspection, in the order a
 * person would work through it. An empty list means it can be filed.
 */
export function missingForInspection(draft) {
  const missing = [];
  INSPECTION_SIDES.forEach((s) => !draft.sides?.[s.id] && missing.push(`${s.label} photo`));
  INSPECTION_CLOSE_UPS.forEach((c) => !draft.closeUps?.[c.id] && missing.push(c.label));
  if (!draft.video?.url) missing.push('Walk-around video');
  const km = Number(draft.odometer);
  if (draft.odometer === '' || draft.odometer == null || !Number.isFinite(km) || km < 0) {
    missing.push('Odometer reading');
  }
  return missing;
}

/**
 * Every photo and the video on an inspection, for showing it. Works for
 * records filed before the close-ups and video existed.
 */
export function inspectionMedia(record) {
  if (!record) return [];
  const out = [];
  const sides = record.sides || {};
  INSPECTION_SIDES.forEach((s) => sides[s.id] && out.push({ kind: 'photo', group: 'Sides', id: s.id, label: s.label, url: sides[s.id] }));
  LEGACY_SIDES.forEach((s) => sides[s.id] && out.push({ kind: 'photo', group: 'Sides', id: s.id, label: s.label, url: sides[s.id] }));
  // Any other side a record carries (from an older or different screen) is still shown.
  Object.entries(sides).forEach(([id, url]) => {
    const known = [...INSPECTION_SIDES, ...LEGACY_SIDES].some((s) => s.id === id);
    if (url && !known) out.push({ kind: 'photo', group: 'Sides', id, label: id, url });
  });
  const closeUps = record.closeUps || {};
  INSPECTION_CLOSE_UPS.forEach(
    (c) => closeUps[c.id] && out.push({ kind: 'photo', group: 'Close-ups', id: c.id, label: c.label, url: closeUps[c.id] })
  );
  (record.photos || []).forEach(
    (url, i) => url && out.push({ kind: 'photo', group: 'Damage', id: `damage-${i}`, label: `Damage ${i + 1}`, url })
  );
  if (record.video?.url) {
    out.push({ kind: 'video', group: 'Video', id: 'video', label: 'Walk-around video', url: record.video.url });
  }
  return out;
}

/** "Filed 28 Nov, 7:00 pm by Ravi (staff)" material, without formatting. */
export const filedBy = (record) => record?.by || record?.byEmail || '';

/** Is this an inspection staff recorded, rather than one a customer filed under the old screen? */
export const isStaffRecord = (record) => record?.role === 'staff';
