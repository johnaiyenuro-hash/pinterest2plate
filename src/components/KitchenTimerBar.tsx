'use client';

import { useEffect, useState } from 'react';
import { BellRing, Pause, Play, Plus, RotateCcw, Timer, Volume2, VolumeX, X } from 'lucide-react';
import {
  playTimerChimeOnce,
  startRepeatingTimerAlarm,
  stopRepeatingTimerAlarm,
  unlockTimerAudio,
} from '@/lib/timerAudio';

export interface ActiveTimer {
  id: string;
  label: string;
  recipeTitle: string;
  totalSeconds: number;
  remainingSeconds: number;
  endsAt: number | null;
  running: boolean;
  finished: boolean;
  alarmSilenced?: boolean;
}

function formatTime(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function KitchenTimerBar({
  timers,
  onUpdateTimers,
}: {
  timers: ActiveTimer[];
  onUpdateTimers: React.Dispatch<React.SetStateAction<ActiveTimer[]>>;
}) {
  const [soundEnabled, setSoundEnabled] = useState(true);

  const hasRunning = timers.some((t) => t.running && !t.finished);
  const hasRinging = timers.some((t) => t.finished && !t.alarmSilenced);

  // Wall-clock accurate countdown (resilient to mobile tab throttling & screen lock)
  useEffect(() => {
    if (!hasRunning) return;

    const syncTimers = () => {
      const now = Date.now();
      onUpdateTimers((prev) => {
        let changed = false;
        const nextList = prev.map((t) => {
          if (!t.running || t.finished) return t;
          const targetEndsAt = t.endsAt ?? now + t.remainingSeconds * 1000;
          const nextRemaining = Math.max(0, Math.ceil((targetEndsAt - now) / 1000));
          if (nextRemaining <= 0) {
            changed = true;
            return {
              ...t,
              remainingSeconds: 0,
              endsAt: null,
              running: false,
              finished: true,
              alarmSilenced: false,
            };
          }
          if (nextRemaining !== t.remainingSeconds || t.endsAt !== targetEndsAt) {
            changed = true;
            return { ...t, remainingSeconds: nextRemaining, endsAt: targetEndsAt };
          }
          return t;
        });
        return changed ? nextList : prev;
      });
    };

    const interval = setInterval(syncTimers, 500);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') syncTimers();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [hasRunning, onUpdateTimers]);

  // Repeating audible alarm while any timer is finished & unsilenced
  useEffect(() => {
    if (hasRinging && soundEnabled) {
      startRepeatingTimerAlarm();
    } else {
      stopRepeatingTimerAlarm();
    }
    return () => {
      stopRepeatingTimerAlarm();
    };
  }, [hasRinging, soundEnabled]);

  if (timers.length === 0) return null;

  return (
    <div
      className="no-print fixed top-[max(0.75rem,env(safe-area-inset-top))] inset-x-3 sm:top-auto sm:bottom-5 sm:left-5 sm:right-auto z-[70] flex flex-col gap-2 sm:max-w-xs sm:w-[calc(100vw-2.5rem)]"
      role="region"
      aria-label="Active kitchen timers"
    >
      {timers.map((timer) => {
        const pct =
          timer.totalSeconds > 0
            ? ((timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds) * 100
            : 100;
        const isRinging = timer.finished && !timer.alarmSilenced;

        return (
          <div
            key={timer.id}
            className={`overflow-hidden rounded-2xl border p-3 shadow-2xl backdrop-blur-md transition-colors ${
              isRinging
                ? 'border-[#F97316] bg-[#D93B22] text-white'
                : timer.finished
                  ? 'border-[#2D6A4F] bg-[#2D6A4F] text-white'
                  : 'border-white/15 bg-[#1C1917]/95 text-white'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {timer.finished ? (
                  <BellRing className={`h-4 w-4 shrink-0 ${isRinging ? 'animate-bounce' : ''}`} />
                ) : (
                  <Timer className="h-4 w-4 shrink-0 text-[#F97316]" />
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold">{timer.label}</p>
                  <p className="truncate text-[10px] opacity-80">{timer.recipeTitle}</p>
                </div>
              </div>

              <span className="font-mono text-base font-bold tabular-nums shrink-0">
                {timer.finished ? 'Done!' : formatTime(timer.remainingSeconds)}
              </span>

              <div className="flex items-center gap-1 shrink-0">
                {!timer.finished && (
                  <>
                    <button
                      type="button"
                      aria-label={soundEnabled ? 'Mute timer alarm' : 'Unmute timer alarm'}
                      title={soundEnabled ? 'Sound on (tap to test or mute)' : 'Sound muted'}
                      onClick={() => {
                        unlockTimerAudio();
                        setSoundEnabled((prev) => {
                          const next = !prev;
                          if (next) playTimerChimeOnce();
                          return next;
                        });
                      }}
                      className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
                    >
                      {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 text-[#F97316]" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5 opacity-60" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={timer.running ? 'Pause timer' : 'Resume timer'}
                      onClick={() => {
                        unlockTimerAudio();
                        onUpdateTimers((prev) =>
                          prev.map((t) => {
                            if (t.id !== timer.id) return t;
                            if (t.running) {
                              const rem = t.endsAt
                                ? Math.max(1, Math.ceil((t.endsAt - Date.now()) / 1000))
                                : t.remainingSeconds;
                              return { ...t, running: false, remainingSeconds: rem, endsAt: null };
                            }
                            return {
                              ...t,
                              running: true,
                              endsAt: Date.now() + t.remainingSeconds * 1000,
                            };
                          }),
                        );
                      }}
                      className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
                    >
                      {timer.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  aria-label="Reset timer"
                  onClick={() => {
                    unlockTimerAudio();
                    onUpdateTimers((prev) =>
                      prev.map((t) =>
                        t.id === timer.id
                          ? {
                              ...t,
                              remainingSeconds: t.totalSeconds,
                              endsAt: Date.now() + t.totalSeconds * 1000,
                              running: true,
                              finished: false,
                              alarmSilenced: false,
                            }
                          : t,
                      ),
                    );
                  }}
                  className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  aria-label="Dismiss timer"
                  onClick={() =>
                    onUpdateTimers((prev) => prev.filter((t) => t.id !== timer.id))
                  }
                  className="rounded-lg bg-white/15 p-1.5 hover:bg-white/25"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {timer.finished ? (
              <div className="mt-2.5 flex items-center gap-2">
                {isRinging && (
                  <button
                    type="button"
                    onClick={() => {
                      stopRepeatingTimerAlarm();
                      onUpdateTimers((prev) =>
                        prev.map((t) => (t.id === timer.id ? { ...t, alarmSilenced: true } : t)),
                      );
                    }}
                    className="flex-1 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#D93B22] shadow-sm hover:bg-white/90"
                  >
                    Stop Sound
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    unlockTimerAudio();
                    onUpdateTimers((prev) =>
                      prev.map((t) =>
                        t.id === timer.id
                          ? {
                              ...t,
                              totalSeconds: 60,
                              remainingSeconds: 60,
                              endsAt: Date.now() + 60_000,
                              running: true,
                              finished: false,
                              alarmSilenced: false,
                            }
                          : t,
                      ),
                    );
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/30"
                >
                  <Plus className="h-3 w-3" />
                  1m
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTimers((prev) => prev.filter((t) => t.id !== timer.id))
                  }
                  className="rounded-xl bg-black/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-black/30"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#F97316] transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
