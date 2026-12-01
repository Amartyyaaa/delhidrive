// A filed inspection, read-only. The customer sees this on their booking; the
// admin console shows it too, with an Edit button that only staff get.

import { ClipboardCheck, FileDown, Gauge, Fuel, Video, Pencil, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { handoverReportPdf } from '../lib/pdf';
import { openFile } from '../lib/useFileUrls';
import { fmtDateTime, cx } from '../lib/format';
import { PHASE_LABEL, inspectionMedia, filedBy, isStaffRecord } from '../lib/inspection';
import { Button, Badge } from './ui';

export default function InspectionRecord({ booking, car, phase, onEdit }) {
  const record = booking.inspections?.[phase];
  if (!record) return null;

  const media = inspectionMedia(record);
  const photos = media.filter((m) => m.kind === 'photo');
  const video = media.find((m) => m.kind === 'video');
  const issues = (record.checklist || []).filter((c) => !c.ok);
  const groups = ['Sides', 'Close-ups', 'Damage'].map((g) => [g, photos.filter((p) => p.group === g)]).filter(([, l]) => l.length);

  return (
    <div className="space-y-4" data-testid={`inspection-record-${phase}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="flex items-center gap-2 text-[14.5px]">
            <ClipboardCheck size={15} className="text-brand-300" />
            {PHASE_LABEL[phase]}
          </h4>
          <p className="mt-0.5 text-[12px] text-slate-400">
            Filed {record.at ? fmtDateTime(record.at) : '—'}
            {filedBy(record) ? ` by ${filedBy(record)}` : ''}
            {isStaffRecord(record) ? ' (DelhiDrive team)' : ''}
            {record.editedAt ? ` · edited ${fmtDateTime(record.editedAt)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={issues.length ? 'warning' : 'success'} icon={issues.length ? AlertTriangle : CheckCircle2}>
            {issues.length ? `${issues.length} issue${issues.length === 1 ? '' : 's'}` : 'No issues'}
          </Badge>
          <Button size="sm" variant="secondary" icon={FileDown} onClick={() => handoverReportPdf(booking, car, phase)}>
            Report PDF
          </Button>
          {onEdit && (
            <Button size="sm" variant="secondary" icon={Pencil} onClick={onEdit} data-testid={`inspection-edit-${phase}`}>
              Edit
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          [Gauge, 'Odometer', record.odometer != null && record.odometer !== '' ? `${Number(record.odometer).toLocaleString('en-IN')} km` : '—'],
          [Fuel, car?.fuel === 'EV' ? 'Charge' : 'Fuel', record.fuelLevel != null ? `${record.fuelLevel}%` : '—'],
          [Video, 'Video', video ? (record.video?.seconds ? `${record.video.seconds}s` : 'Recorded') : '—'],
        ].map(([Icon, k, v]) => (
          <div key={k} className="panel-tight p-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-500">
              <Icon size={12} /> {k}
            </p>
            <p className="mt-1 text-[13.5px] font-semibold text-white">{v}</p>
          </div>
        ))}
      </div>

      {groups.map(([group, list]) => (
        <div key={group}>
          <p className="label">{group}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {list.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => openFile(p.url)}
                className="group overflow-hidden rounded-xl border border-white/10 bg-ink-950 text-left transition hover:border-brand-400/40"
                title={`Open ${p.label}`}
              >
                <img src={p.url} alt={p.label} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                <span className="block truncate px-2 py-1.5 text-[11px] text-slate-400 group-hover:text-slate-200">
                  {p.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}

      {video && (
        <div>
          <p className="label">Walk-around video</p>
          <video src={video.url} controls playsInline preload="metadata" className="aspect-video w-full max-w-xl rounded-xl border border-white/10 bg-black" />
        </div>
      )}

      {issues.length > 0 && (
        <div>
          <p className="label">Issues found</p>
          <ul className="space-y-1">
            {issues.map((c) => (
              <li key={c.label} className="text-[12.5px] text-rose-200">
                • {c.label}
              </li>
            ))}
          </ul>
        </div>
      )}

      {record.notes && (
        <p className={cx('rounded-xl border border-white/10 bg-ink-950/50 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-slate-300')}>
          <span className="font-semibold text-white">Notes: </span>
          {record.notes}
        </p>
      )}
    </div>
  );
}
