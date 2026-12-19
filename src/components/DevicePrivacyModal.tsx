'use client';

import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { PlannerUserState } from '@/lib/storage';
import type { Board, Recipe } from '@/lib/types';

export interface LocalBackupPayload {
  version: 1;
  exportedAt: string;
  boards: Board[];
  recipes: Recipe[];
  state: Partial<PlannerUserState>;
}

interface DevicePrivacyModalProps {
  open: boolean;
  initialClaimToken?: string;
  localRecipeCount: number;
  customShopCount: number;
  onImportPrivateData: (data: {
    boards: Board[];
    recipes: Recipe[];
    state?: Partial<PlannerUserState> | null;
  }) => { addedRecipes: number; addedBoards: number };
  onBuildBackup: () => LocalBackupPayload;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function DevicePrivacyModal({
  open,
  initialClaimToken,
  localRecipeCount,
  customShopCount,
  onImportPrivateData,
  onBuildBackup,
  onClose,
  onNotify,
}: DevicePrivacyModalProps) {
  const [claimToken, setClaimToken] = useState(initialClaimToken || '');
  const [showClaimInput, setShowClaimInput] = useState(Boolean(initialClaimToken));
  const [busyAction, setBusyAction] = useState<'claim' | 'wipe' | null>(null);
  const [claimResult, setClaimResult] = useState<{
    recipesCount: number;
    boardsCount: number;
    wiped: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialClaimToken) {
      setClaimToken(initialClaimToken);
      setShowClaimInput(true);
      setError(null);
    }
  }, [initialClaimToken]);

  if (!open) return null;

  const handleClaimFromCloud = async (wipeCloud: boolean) => {
    const cleanToken = claimToken.trim();
    if (!cleanToken) {
      setError('Paste your private transfer code first.');
      return;
    }

    setBusyAction('claim');
    setError(null);
    try {
      const res = await fetch('/api/migrate-local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: cleanToken, wipeCloud }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not transfer saved recipes.');
      }

      const incomingBoards = Array.isArray(data.boards) ? (data.boards as Board[]) : [];
      const incomingRecipes = Array.isArray(data.recipes) ? (data.recipes as Recipe[]) : [];
      const incomingState = (data.state || null) as Partial<PlannerUserState> | null;

      onImportPrivateData({
        boards: incomingBoards,
        recipes: incomingRecipes,
        state: incomingState,
      });

      setClaimResult({
        recipesCount: incomingRecipes.length,
        boardsCount: incomingBoards.length,
        wiped: Boolean(wipeCloud && data.wiped),
      });

      if (incomingRecipes.length > 0) {
        onNotify(`Saved ${incomingRecipes.length} private recipes onto this device!`);
      } else {
        onNotify('Saved your private settings onto this device.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleWipeCloudCopy = async () => {
    const cleanToken = claimToken.trim();
    if (!cleanToken) {
      setError('Enter your private transfer code to delete the old cloud copy.');
      return;
    }

    setBusyAction('wipe');
    setError(null);
    try {
      const res = await fetch('/api/migrate-local', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: cleanToken, wipeOnly: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not delete old cloud copy.');
      }
      setClaimResult((prev) =>
        prev
          ? { ...prev, wiped: true }
          : { recipesCount: 0, boardsCount: 0, wiped: true },
      );
      onNotify('Old cloud copy permanently deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete cloud copy');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportBackup = () => {
    try {
      const payload = onBuildBackup();
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      a.download = `pin2plate-private-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify('Downloaded private backup file');
    } catch {
      onNotify('Could not export backup file');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<LocalBackupPayload>;
      const boards = Array.isArray(parsed.boards) ? parsed.boards : [];
      const recipes = Array.isArray(parsed.recipes) ? parsed.recipes : [];
      const state = parsed.state || null;

      if (boards.length === 0 && recipes.length === 0 && !state) {
        setError('That file does not look like a Pin2Plate backup.');
        return;
      }

      const result = onImportPrivateData({ boards, recipes, state });
      setError(null);
      onNotify(
        `Restored ${result.addedRecipes} recipe${result.addedRecipes === 1 ? '' : 's'} privately on this device`,
      );
      onClose();
    } catch {
      setError('Could not read that backup file. Please choose a valid .json backup.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Private Device Storage"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#1C1917]/60 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-[#E8E1D7] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 pb-0.5 sm:hidden bg-[#FCFBF8]">
          <span className="h-1 w-10 rounded-full bg-[#DED5C8]" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#EFE8DF] bg-[#FCFBF8] px-5 sm:px-6 py-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#2D6A4F]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#2D6A4F]">
              <Lock className="h-3 w-3" />
              Local-Only Mode
            </div>
            <h2 className="mt-1 font-serif text-xl font-semibold text-[#1C1917]">
              Private on This Device
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy panel"
            className="rounded-xl p-2 text-[#8A8177] hover:bg-[#FAF7F2] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="thin-scroll flex-1 overflow-y-auto px-5 sm:px-6 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5">
          {/* Privacy Reassurance Card */}
          <div className="flex items-start gap-3 rounded-2xl border border-[#D3E3D9] bg-[#F5F8F4] p-4 text-xs text-[#244D3B]">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#2D6A4F] mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-[#1C1917]">Only visible on this phone / browser</p>
              <p className="leading-relaxed">
                Every recipe you import, edit, or mark as Made It — plus your shopping list and custom shops — is saved privately on this device. Nobody else who opens Pin2Plate can see your changes.
              </p>
              <p className="pt-1 text-[11px] font-semibold text-[#2D6A4F] tabular-nums">
                Saved on this device: {localRecipeCount} private recipe{localRecipeCount === 1 ? '' : 's'} · {customShopCount} custom shop{customShopCount === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {/* Private One-Time Transfer from Previous Cloud DB */}
          <div className="rounded-2xl border border-[#E8E1D7] bg-[#FAF7F2] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#D93B22]" />
                <h3 className="text-xs font-bold text-[#1C1917]">
                  Transfer Previously Saved Recipes
                </h3>
              </div>
              {!showClaimInput && (
                <button
                  type="button"
                  onClick={() => setShowClaimInput(true)}
                  className="text-[11px] font-bold text-[#D93B22] hover:underline"
                >
                  Enter Code
                </button>
              )}
            </div>

            {showClaimInput ? (
              <div className="space-y-3">
                <p className="text-[11px] leading-relaxed text-[#575049]">
                  Pull your previously imported Pinterest recipes onto this phone privately. Once they appear, you can erase the old cloud copy so nothing stays on the server.
                </p>

                <input
                  type="text"
                  value={claimToken}
                  onChange={(e) => {
                    setClaimToken(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Paste private transfer code..."
                  className="w-full rounded-xl border border-[#DED5C8] bg-white px-3.5 py-2.5 font-mono text-base sm:text-xs text-[#1C1917] placeholder:text-[#A89E91] focus:border-[#D93B22] focus:outline-none"
                />

                {error && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {error}
                  </p>
                )}

                {claimResult ? (
                  <div className="rounded-xl border border-[#D3E3D9] bg-white p-3 space-y-2.5 text-xs">
                    <div className="flex items-center gap-2 font-bold text-[#2D6A4F]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Saved {claimResult.recipesCount} recipe{claimResult.recipesCount === 1 ? '' : 's'} onto this device!
                      </span>
                    </div>
                    {claimResult.wiped ? (
                      <p className="text-[11px] text-[#575049]">
                        The old cloud copy has been permanently deleted. Your recipes now live only on this device.
                      </p>
                    ) : (
                      <div className="space-y-2 pt-1">
                        <p className="text-[11px] text-[#575049]">
                          Confirm your recipes are visible on this phone, then erase the old cloud copy:
                        </p>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={handleWipeCloudCopy}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          {busyAction === 'wipe' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          Delete Old Cloud Copy Permanently
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null || !claimToken.trim()}
                      onClick={() => handleClaimFromCloud(false)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D93B22] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#B82D17] disabled:opacity-45"
                    >
                      {busyAction === 'claim' ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      Save My Recipes to This Device
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-[#6B645C]">
                Have a private transfer link or code for your earlier Pinterest recipes? Tap <strong>Enter Code</strong> to bring them onto this phone.
              </p>
            )}
          </div>

          {/* Local Backup & Restore */}
          <div className="space-y-2.5 border-t border-[#EFE8DF] pt-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8A8177]">
              Private Device Backup
            </p>
            <p className="text-xs text-[#6B645C] leading-relaxed">
              Save a backup file to your phone anytime or move your private recipes to a new device without using a cloud server.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1C1917] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-[#332E2A]"
              >
                <Download className="h-3.5 w-3.5" />
                Export Backup
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DED5C8] bg-white px-3.5 py-2.5 text-xs font-bold text-[#1C1917] hover:bg-[#FAF7F2]"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
