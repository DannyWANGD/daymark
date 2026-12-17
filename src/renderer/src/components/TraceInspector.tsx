import { Camera, ImagePlus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  clampMinute,
  formatDuration,
  formatMin,
  getEffectiveEndMin,
  getNowMinutes,
  hexToRgba,
  parseTimeStr
} from '@shared/time'
import type { EnergyLevel, MediaAttachment } from '@shared/types'
import { useDaymarkStore } from '@renderer/store/useDaymarkStore'
import { CategoryIcon } from './CategoryIcon'

const ENERGY_OPTIONS: { value: EnergyLevel | 'auto'; label: string }[] = [
  { value: 'auto', label: 'Auto (Pillar)' },
  { value: 'high', label: 'High Focus' },
  { value: 'restorative', label: 'Restorative' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'low', label: 'Low Energy' }
]

export function TraceInspector() {
  const {
    day,
    todayKey,
    selectedDate,
    categories,
    selectedTraceId,
    updateTrace,
    deleteTrace,
    attachMediaDialog,
    pasteMediaImage,
    removeAttachment
  } = useDaymarkStore()

  const trace = day?.traces.find((t) => t.id === selectedTraceId)
  const isToday = selectedDate === todayKey

  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [startStr, setStartStr] = useState('')
  const [endStr, setEndStr] = useState('')
  const [lightbox, setLightbox] = useState<MediaAttachment | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const noteSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingNoteRef = useRef<{ traceId: string; date: string; value: string } | null>(null)

  // Flush any pending debounced note save before switching trace or unmounting
  const flushPendingNote = () => {
    if (noteSaveTimerRef.current) {
      clearTimeout(noteSaveTimerRef.current)
      noteSaveTimerRef.current = null
    }
    const pending = pendingNoteRef.current
    if (pending) {
      pendingNoteRef.current = null
      void updateTrace(pending.traceId, { note: pending.value }, false, pending.date)
    }
  }

  useEffect(() => {
    return () => {
      flushPendingNote()
    }
  }, [trace?.id, selectedDate])

  useEffect(() => {
    if (!trace) return
    setTitle(trace.title)
    setNote(trace.note || '')
    setStartStr(formatMin(trace.startMin))
    setEndStr(formatMin(getEffectiveEndMin(trace, isToday, getNowMinutes())))
    if (trace.title === 'New trace') {
      setTimeout(() => {
        titleRef.current?.focus()
        titleRef.current?.select()
      }, 20)
    }
  }, [trace?.id, trace?.startMin, trace?.endMin, trace?.isOngoing])

  // Global Ctrl+V clipboard image paste while inspecting a trace
  useEffect(() => {
    if (!trace) return
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile()
          if (!blob) continue
          e.preventDefault()
          const reader = new FileReader()
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              void pasteMediaImage(trace.id, reader.result)
            }
          }
          reader.readAsDataURL(blob)
          break
        }
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [trace?.id])

  if (!trace) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6 text-[var(--ink-secondary)]">
        <p className="font-serif-editorial text-[20px] text-[var(--ink-primary)]">No trace selected</p>
        <p className="mt-1 text-xs">Click any block on the 24-hour rail to inspect notes, energy, or attach a memory.</p>
      </div>
    )
  }

  const activeCat = categories.find((c) => c.id === trace.categoryId) || categories[0]
  const effectiveEnd = getEffectiveEndMin(trace, isToday, getNowMinutes())
  const durationMin = Math.max(5, effectiveEnd - trace.startMin)

  const commitTimes = (nextStartStr: string, nextEndStr: string) => {
    const s = parseTimeStr(nextStartStr)
    const e = parseTimeStr(nextEndStr)
    if (s !== null && e !== null && e > s) {
      void updateTrace(trace.id, { startMin: s, endMin: e, isOngoing: false }, true)
    } else {
      setStartStr(formatMin(trace.startMin))
      setEndStr(formatMin(effectiveEnd))
    }
  }

  const nudgeDuration = (deltaMin: number) => {
    const nextEnd = clampMinute(Math.max(trace.startMin + 10, effectiveEnd + deltaMin), 1440)
    void updateTrace(trace.id, { endMin: nextEnd, isOngoing: false }, true)
  }

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))
    for (const file of files) {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          void pasteMediaImage(trace.id, reader.result)
        }
      }
      reader.readAsDataURL(file)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
      {/* Title */}
      <div>
        <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1.5">
          Trace Title
        </label>
        <input
          ref={titleRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            const clean = title.trim() || 'Untitled trace'
            if (clean !== trace.title) void updateTrace(trace.id, { title: clean }, true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
          className="w-full px-3 py-2 rounded-xl border text-[14px] font-medium outline-none selectable focus:border-[var(--border-strong)]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)'
          }}
        />
      </div>

      {/* Time Interval & Duration */}
      <div
        className="p-3 rounded-xl border space-y-2.5"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)'
        }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)]">
            Interval
          </span>
          <span className="font-mono-horology text-xs font-medium text-[var(--ink-primary)]">
            {formatDuration(durationMin)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="block text-[10px] text-[var(--ink-tertiary)] mb-1">Start</span>
            <input
              value={startStr}
              onChange={(e) => setStartStr(e.target.value)}
              onBlur={() => commitTimes(startStr, endStr)}
              onKeyDown={(e) => e.key === 'Enter' && commitTimes(startStr, endStr)}
              className="w-full px-2.5 py-1.5 rounded-lg border font-mono-horology text-xs outline-none selectable"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)'
              }}
            />
          </div>
          <div>
            <span className="block text-[10px] text-[var(--ink-tertiary)] mb-1">End</span>
            <input
              value={endStr}
              onChange={(e) => setEndStr(e.target.value)}
              onBlur={() => commitTimes(startStr, endStr)}
              onKeyDown={(e) => e.key === 'Enter' && commitTimes(startStr, endStr)}
              className="w-full px-2.5 py-1.5 rounded-lg border font-mono-horology text-xs outline-none selectable"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)'
              }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div className="flex items-center gap-1">
            {[-15, 15, 30].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() => nudgeDuration(delta)}
                className="px-2 py-0.5 rounded-md font-mono-horology text-[10.5px] border hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                {delta > 0 ? `+${delta}m` : `${delta}m`}
              </button>
            ))}
          </div>
          {isToday && (
            <button
              type="button"
              onClick={() =>
                void updateTrace(
                  trace.id,
                  {
                    isOngoing: !trace.isOngoing,
                    endMin: !trace.isOngoing ? getNowMinutes() : effectiveEnd
                  },
                  true
                )
              }
              className="text-[11px] font-medium px-2 py-0.5 rounded-md transition-colors cursor-pointer"
              style={{
                color: trace.isOngoing ? 'var(--accent-meridian)' : 'var(--ink-secondary)',
                backgroundColor: trace.isOngoing ? 'var(--accent-meridian-soft)' : 'transparent'
              }}
            >
              {trace.isOngoing ? '● Live Ongoing' : 'Mark Ongoing'}
            </button>
          )}
        </div>
      </div>

      {/* Life Pillar & Sub-category */}
      <div className="space-y-2">
        <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)]">
          Pillar
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {categories.map((cat) => {
            const active = trace.categoryId === cat.id
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => void updateTrace(trace.id, { categoryId: cat.id, subCategoryId: null }, true)}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-all cursor-pointer text-left"
                style={{
                  backgroundColor: active ? hexToRgba(cat.color, 0.16) : 'var(--bg-surface)',
                  borderColor: active ? cat.color : 'var(--border-hairline)',
                  color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)'
                }}
              >
                <CategoryIcon name={cat.icon} size={13} style={{ color: cat.color }} className="shrink-0" />
                <span className="truncate">{cat.name}</span>
              </button>
            )
          })}
        </div>

        {activeCat && activeCat.subCategories.length > 0 && (
          <select
            value={trace.subCategoryId || ''}
            onChange={(e) =>
              void updateTrace(trace.id, { subCategoryId: e.target.value || null }, true)
            }
            className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)'
            }}
          >
            <option value="">General {activeCat.name}</option>
            {activeCat.subCategories.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Energy Override */}
      <div>
        <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1.5">
          Energy Signature
        </label>
        <div className="flex flex-wrap gap-1.5">
          {ENERGY_OPTIONS.map((opt) => {
            const current = trace.energyOverride || 'auto'
            const active = current === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() =>
                  void updateTrace(
                    trace.id,
                    { energyOverride: opt.value === 'auto' ? null : opt.value },
                    true
                  )
                }
                className="px-2.5 py-1 rounded-lg border text-[11px] transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--ink-primary)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--ink-primary)' : 'var(--border-hairline)',
                  color: active ? 'var(--bg-surface)' : 'var(--ink-secondary)'
                }}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Notes */}
      <div>
        <label className="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)] mb-1.5">
          Field Notes
        </label>
        <textarea
          value={note}
          onChange={(e) => {
            const val = e.target.value
            setNote(val)
            pendingNoteRef.current = { traceId: trace.id, date: selectedDate, value: val }
            if (noteSaveTimerRef.current) clearTimeout(noteSaveTimerRef.current)
            noteSaveTimerRef.current = setTimeout(() => {
              flushPendingNote()
            }, 380)
          }}
          onBlur={() => {
            flushPendingNote()
          }}
          rows={5}
          placeholder="What stood out during this hour? Thoughts, passages, small wins... (multi-line notes display right inside taller timeline blocks)"
          className="w-full px-3 py-2.5 rounded-xl border text-xs leading-relaxed outline-none resize-y selectable focus:border-[var(--border-strong)]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)'
          }}
        />
      </div>

      {/* Local Visual Memories / Photos */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wider font-medium text-[var(--ink-tertiary)]">
            <Camera size={12} />
            <span>Visual Trace ({trace.attachments.length})</span>
          </label>
          <button
            type="button"
            onClick={() => void attachMediaDialog(trace.id)}
            className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <ImagePlus size={12} />
            <span>Add Photo</span>
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleFileDrop}
          className="rounded-xl border border-dashed p-3 transition-colors"
          style={{
            borderColor: dragOver ? 'var(--accent-meridian)' : 'var(--border-strong)',
            backgroundColor: dragOver ? 'var(--accent-meridian-soft)' : 'var(--bg-elevated)'
          }}
        >
          {trace.attachments.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              {trace.attachments.map((att) => {
                const src = `daymark-media://vault/${att.relPath}`
                return (
                  <div
                    key={att.id}
                    className="relative aspect-[4/3] rounded-lg overflow-hidden border group cursor-pointer"
                    style={{ borderColor: 'var(--border-hairline)' }}
                    onClick={() => setLightbox(att)}
                  >
                    <img src={src} alt={att.caption || 'Trace memory'} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        void removeAttachment(trace.id, att)
                      }}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      title="Remove attachment"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="text-center text-[11px] text-[var(--ink-tertiary)] py-2">
              Drop an image here, click <strong className="font-medium text-[var(--ink-secondary)]">Add Photo</strong>, or press{' '}
              <span className="font-mono-horology">Ctrl+V</span> to paste a screenshot locally.
            </p>
          )}
        </div>
      </div>

      {/* Delete Action */}
      <div className="pt-2 border-t flex justify-end" style={{ borderColor: 'var(--border-hairline)' }}>
        <button
          type="button"
          onClick={() => void deleteTrace(trace.id)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-[var(--ink-secondary)] hover:text-[#B85D3B] hover:bg-[var(--accent-meridian-soft)] transition-colors cursor-pointer"
        >
          <Trash2 size={13} />
          <span>Remove Trace</span>
        </button>
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-8 cursor-zoom-out"
        >
          <img
            src={`daymark-media://vault/${lightbox.relPath}`}
            alt="Visual trace"
            className="max-w-full max-h-full rounded-xl shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  )
}
