// The pickup and return inspection — recorded by DelhiDrive staff, in the
// admin console. Customers see the result read-only (InspectionRecord); they
// cannot record or change it, and the database refuses it if they try.
//
// The sections follow the DelhiDrive app's inspection screen: four sides,
// four close-ups, a walk-around video, then the odometer, fuel, a checklist and
// any damage.

import { useState } from 'react';
import { Camera, Check, X, ClipboardCheck, Gauge, Loader2, RotateCcw, Trash2, ImagePlus } from 'lucide-react';
import { uploadInspectionMedia } from '../lib/db';
import { useNotify } from '../lib/notify';
import { useAuth } from '../lib/auth';
import { compressImage } from '../lib/image';
import { fmtDateTime, cx } from '../lib/format';
import {
  INSPECTION_SIDES,
  INSPECTION_CLOSE_UPS,
  INSPECTION_CHECKLIST,
  WALKAROUND,
  MAX_DAMAGE_PHOTOS,
  PHASE_LABEL,
  missingForInspection,
  isStaffRecord,
} from '../lib/inspection';
import { Button, Badge, Field, Input, Textarea, Slider } from './ui';
import WalkaroundVideo from './WalkaroundVideo';

/** A photo slot: tap to take it, tap again to retake. */
function Shot({ label, hint, url, busy, onPick, testId, wide = false }) {
  return (
    <div className={cx('panel-tight overflow-hidden', url && 'border-emerald-400/30')}>
      <label
        className={cx(
          'relative flex cursor-pointer items-center gap-3 p-2.5 transition hover:bg-white/[0.03]',
          busy && 'pointer-events-none'
        )}
      >
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          data-testid={testId}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) onPick(f);
          }}
        />
        <span
          className={cx(
            'relative grid shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-ink-950 text-slate-500',
            wide ? 'h-20 w-28' : 'h-16 w-20'
          )}
        >
          {url ? <img src={url} alt={label} className="h-full w-full object-cover" /> : <Camera size={18} />}
          {busy && (
            <span className="absolute inset-0 grid place-items-center bg-ink-950/75">
              <Loader2 size={16} className="animate-spin text-slate-200" />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-white">
            {label}
            {url && <Check size={13} className="text-emerald-400" />}
          </span>
          {hint && <span className="mt-0.5 block text-[11.5px] leading-snug text-slate-400">{hint}</span>}
        </span>
        <span className="shrink-0 text-slate-500">{url ? <RotateCcw size={15} /> : <Camera size={15} />}</span>
      </label>
    </div>
  );
}

export default function HandoverChecklist({ booking, car, phase, onSave, onCancel }) {
  const { toast } = useNotify();
  const { user } = useAuth();
  const existing = booking.inspections?.[phase] || null;
  // Editing a staff record keeps who first filed it; a customer-filed record
  // from the old screen is replaced by a staff one.
  const editing = isStaffRecord(existing);

  const [checklist, setChecklist] = useState(
    existing?.checklist?.length ? existing.checklist : INSPECTION_CHECKLIST.map((label) => ({ label, ok: true }))
  );
  const [odometer, setOdometer] = useState(existing?.odometer ?? '');
  const [fuelLevel, setFuelLevel] = useState(existing?.fuelLevel ?? 100);
  const [notes, setNotes] = useState(existing?.notes || '');
  const [sides, setSides] = useState(existing?.sides || {});
  const [closeUps, setCloseUps] = useState(existing?.closeUps || {});
  const [video, setVideo] = useState(existing?.video || null);
  const [photos, setPhotos] = useState(existing?.photos || []);
  const [busy, setBusy] = useState({}); // slot -> true while uploading
  const [saving, setSaving] = useState(false);

  const uploading = Object.values(busy).some(Boolean);
  const draft = { sides, closeUps, video, odometer };
  const missing = missingForInspection(draft);
  const issues = checklist.filter((c) => !c.ok).length;
  const pickupKm = phase === 'return' ? Number(booking.inspections?.pickup?.odometer) || 0 : 0;

  const path = (slot, ext) =>
    `inspections/${user.uid}/${booking.id}/${phase}-${slot}-${Date.now().toString(36)}.${ext}`;

  const withBusy = async (slot, job) => {
    setBusy((b) => ({ ...b, [slot]: true }));
    try {
      await job();
    } catch (err) {
      toast(err.message || 'That upload failed. Try again.', { type: 'error' });
    } finally {
      setBusy((b) => ({ ...b, [slot]: false }));
    }
  };

  // Odometer and the renter-with-plate photo are kept large enough to read.
  const photo = async (slot, file) => {
    const small = await compressImage(file, { maxEdge: 2000, quality: 0.85 });
    return uploadInspectionMedia(path(slot, 'jpg'), small);
  };

  const pickSide = (id, file) => withBusy(`side-${id}`, async () => {
    const url = await photo(`side-${id}`, file);
    setSides((s) => ({ ...s, [id]: url }));
  });
  const pickCloseUp = (id, file) => withBusy(`close-${id}`, async () => {
    const url = await photo(`close-${id}`, file);
    setCloseUps((s) => ({ ...s, [id]: url }));
  });
  const addDamage = (files) => {
    const room = MAX_DAMAGE_PHOTOS - photos.length;
    [...files].slice(0, room).forEach((file, i) =>
      withBusy(`damage-${Date.now()}-${i}`, async () => {
        const url = await photo(`damage-${i}`, file);
        setPhotos((p) => (p.length < MAX_DAMAGE_PHOTOS ? [...p, url] : p));
      })
    );
  };
  const recordVideo = ({ file, seconds }) =>
    withBusy('video', async () => {
      const ext = file.type.includes('mp4') ? 'mp4' : file.type.includes('quicktime') ? 'mov' : 'webm';
      const url = await uploadInspectionMedia(path('video', ext), file);
      setVideo({ url, seconds, type: file.type, size: file.size, at: Date.now() });
    });

  const save = async () => {
    if (uploading) {
      toast('Wait for the uploads to finish.', { type: 'warning' });
      return;
    }
    if (missing.length) {
      toast(`Still needed: ${missing.join(', ')}.`, { type: 'warning', title: 'Not complete yet' });
      return;
    }
    if (pickupKm && Number(odometer) < pickupKm) {
      toast(`The odometer cannot be below the pickup reading of ${pickupKm.toLocaleString('en-IN')} km.`, {
        type: 'warning',
      });
      return;
    }
    setSaving(true);
    try {
      const now = Date.now();
      const staff = user?.name || user?.email || 'DelhiDrive staff';
      const record = {
        ...(existing || {}),
        checklist,
        odometer: Number(odometer),
        fuelLevel: Number(fuelLevel),
        notes: notes.trim(),
        sides,
        closeUps,
        video,
        photos,
        role: 'staff',
        ...(editing
          ? { editedAt: now, editedBy: staff }
          : { at: now, by: staff, byEmail: user?.email || '', editedAt: null, editedBy: null }),
      };
      await onSave({ ...(booking.inspections || {}), [phase]: record });
    } catch (err) {
      toast(err.message || 'Could not save the inspection.', { type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const done = (list, store) => list.filter((x) => store[x.id]).length;

  return (
    <div className="space-y-6" data-testid="inspection-form">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="flex items-center gap-2 text-[15px]">
            <ClipboardCheck size={16} className="text-brand-300" />
            {PHASE_LABEL[phase]}
          </h4>
          <p className="mt-0.5 text-[12px] text-slate-400">
            {editing
              ? `Filed ${fmtDateTime(existing.at)} by ${existing.by}. Changes are recorded as an edit.`
              : 'Recorded by staff. The customer sees it on their booking but cannot change it.'}
          </p>
        </div>
        {existing && !editing && <Badge tone="warning">Replaces the customer's own record</Badge>}
      </div>

      {/* sides */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <p className="label mb-0">Four sides · required</p>
          <Badge tone={done(INSPECTION_SIDES, sides) === INSPECTION_SIDES.length ? 'success' : 'neutral'}>
            {done(INSPECTION_SIDES, sides)}/{INSPECTION_SIDES.length}
          </Badge>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {INSPECTION_SIDES.map((s) => (
            <Shot
              key={s.id}
              label={s.label}
              hint={s.hint}
              url={sides[s.id]}
              busy={busy[`side-${s.id}`]}
              onPick={(f) => pickSide(s.id, f)}
              testId={`shot-side-${s.id}`}
            />
          ))}
        </div>
      </section>

      {/* close-ups */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <p className="label mb-0">Close-ups · required</p>
          <Badge tone={done(INSPECTION_CLOSE_UPS, closeUps) === INSPECTION_CLOSE_UPS.length ? 'success' : 'neutral'}>
            {done(INSPECTION_CLOSE_UPS, closeUps)}/{INSPECTION_CLOSE_UPS.length}
          </Badge>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {INSPECTION_CLOSE_UPS.map((c) => (
            <Shot
              key={c.id}
              label={c.label}
              hint={c.hint}
              url={closeUps[c.id]}
              busy={busy[`close-${c.id}`]}
              onPick={(f) => pickCloseUp(c.id, f)}
              testId={`shot-close-${c.id}`}
              wide
            />
          ))}
        </div>
      </section>

      {/* walk-around video */}
      <section>
        <p className="label">Walk-around video · required</p>
        <p className="mb-2 text-[11.5px] leading-snug text-slate-400">{WALKAROUND.hint}</p>
        <WalkaroundVideo
          value={video}
          uploading={Boolean(busy.video)}
          onRecorded={recordVideo}
          onClear={() => setVideo(null)}
        />
      </section>

      {/* readings */}
      <section className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Odometer reading (km)"
          hint={pickupKm ? `At pickup: ${pickupKm.toLocaleString('en-IN')} km` : 'As shown in the odometer photo.'}
        >
          <div className="relative">
            <Gauge size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <Input
              type="number"
              inputMode="numeric"
              min="0"
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
              placeholder="e.g. 24380"
              className="pl-9"
              data-testid="inspection-odometer"
            />
          </div>
        </Field>
        <Field label={`${car?.fuel === 'EV' ? 'State of charge' : 'Fuel level'} — ${fuelLevel}%`}>
          <div className="pt-2.5">
            <Slider min={0} max={100} step={5} value={Number(fuelLevel)} onChange={setFuelLevel} />
          </div>
        </Field>
      </section>

      {/* checklist */}
      <section>
        <p className="label">Checklist · tap anything that is not right</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {checklist.map((c, i) => (
            <button
              key={c.label}
              type="button"
              onClick={() => setChecklist((list) => list.map((x, j) => (i === j ? { ...x, ok: !x.ok } : x)))}
              className={cx(
                'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[12.5px] transition',
                c.ok
                  ? 'border-emerald-400/25 bg-emerald-500/[0.07] text-slate-300'
                  : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
              )}
            >
              <span
                className={cx(
                  'grid h-5 w-5 shrink-0 place-items-center rounded-md',
                  c.ok ? 'bg-emerald-500/25 text-emerald-300' : 'bg-rose-500/25 text-rose-300'
                )}
              >
                {c.ok ? <Check size={12} /> : <X size={12} />}
              </span>
              <span className="flex-1 leading-snug">{c.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* damage */}
      <section>
        <p className="label">
          Damage photos · if any ({photos.length}/{MAX_DAMAGE_PHOTOS})
        </p>
        <div className="flex flex-wrap gap-2">
          {photos.map((src, i) => (
            <div key={src + i} className="relative h-20 w-28 overflow-hidden rounded-xl border border-white/10">
              <img src={src} alt={`Damage ${i + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 rounded-lg bg-ink-950/85 p-1 text-rose-300"
                aria-label={`Remove damage photo ${i + 1}`}
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
          {photos.length < MAX_DAMAGE_PHOTOS && (
            <label className="grid h-20 w-28 cursor-pointer place-items-center rounded-xl border border-dashed border-white/15 text-slate-500 transition hover:border-brand-400/40 hover:text-brand-300">
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="hidden"
                data-testid="shot-damage"
                onChange={(e) => {
                  const list = [...(e.target.files || [])];
                  e.target.value = '';
                  if (list.length) addDamage(list);
                }}
              />
              <span className="flex flex-col items-center gap-1">
                <ImagePlus size={16} />
                <span className="text-[10.5px]">Add photo</span>
              </span>
            </label>
          )}
        </div>
        <Field label="Damage notes" className="mt-3">
          <Textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Describe any scratch, dent or missing item, with its location on the car."
          />
        </Field>
      </section>

      <div className="sticky bottom-0 -mx-5 border-t border-white/[0.07] bg-ink-900/95 px-5 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        {missing.length > 0 && (
          <p className="mb-2 text-[11.5px] leading-snug text-slate-400" data-testid="inspection-missing">
            Still needed: {missing.join(' · ')}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={save} loading={saving} disabled={saving || uploading} icon={ClipboardCheck} data-testid="inspection-save">
            {editing ? 'Save changes' : `File ${phase === 'pickup' ? 'pickup' : 'return'} inspection`}
          </Button>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
          )}
          {issues > 0 && <Badge tone="warning">{issues} issue{issues === 1 ? '' : 's'} ticked</Badge>}
          {uploading && (
            <span className="flex items-center gap-1.5 text-[12px] text-slate-400">
              <Loader2 size={13} className="animate-spin" /> Uploading…
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
