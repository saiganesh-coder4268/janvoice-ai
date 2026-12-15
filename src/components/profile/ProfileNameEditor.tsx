"use client";

import { useState, type FormEvent } from "react";
import { Check, Loader2, Pencil, RotateCcw, X } from "lucide-react";
import { useAuth } from "@/lib/auth/AuthContext";
import { useI18n } from "@/lib/i18n/I18nContext";
import {
  deriveEmailDefaultName,
  isSensitiveIdentityText,
  resolveProfileDisplayName,
  sanitizeDisplayText,
} from "@/lib/identity/displayName";

interface ProfileNameEditorProps {
  compact?: boolean;
  onSaved?: (newName: string) => void;
}

export default function ProfileNameEditor({
  compact = false,
  onSaved,
}: ProfileNameEditorProps) {
  const { user, updateName } = useAuth();
  const { t } = useI18n();

  const currentName =
    resolveProfileDisplayName({
      publicName: user?.publicName,
      storedName: user?.name,
      email: user?.email,
    }) || "Civic Contributor";
  const emailDefault = deriveEmailDefaultName(user?.email);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(currentName);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const openEditor = () => {
    setDraft(currentName);
    setErr(null);
    setSavedNotice(false);
    setEditing(true);
  };

  const cancelEditor = () => {
    setEditing(false);
    setErr(null);
  };

  const handleSave = async (e?: FormEvent) => {
    e?.preventDefault();
    const cleaned = sanitizeDisplayText(draft, 48);
    if (cleaned.length < 2) {
      setErr("Name must be at least 2 characters.");
      return;
    }
    if (isSensitiveIdentityText(cleaned)) {
      setErr("Avoid email addresses, phone numbers, or generic placeholders.");
      return;
    }

    setSaving(true);
    setErr(null);
    try {
      await updateName(cleaned);
      setEditing(false);
      setSavedNotice(true);
      onSaved?.(cleaned);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not update profile name.");
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  if (!editing) {
    return (
      <div className={compact ? "flex flex-col items-center gap-1" : "space-y-1.5"}>
        <div
          className={`flex items-center gap-2 flex-wrap ${
            compact ? "justify-center" : ""
          }`}
        >
          <span
            className={
              compact
                ? "text-xl font-bold text-foreground text-center break-words"
                : "text-sm font-semibold text-foreground break-words"
            }
          >
            {currentName}
          </span>
          <button
            type="button"
            onClick={openEditor}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-border/80 bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            aria-label={t.profile.editName}
          >
            <Pencil className="h-3 w-3 shrink-0" />
            <span>{t.profile.editName}</span>
          </button>
        </div>
        {savedNotice && (
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            {t.profile.nameUpdated}
          </p>
        )}
        {!compact && (
          <p className="text-[11px] text-muted-foreground">
            {t.profile.emailDefaultHint}
          </p>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => void handleSave(e)}
      className={`w-full space-y-2 ${compact ? "max-w-[310px]" : "max-w-md"}`}
    >
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={48}
          placeholder={t.profile.displayNamePlaceholder}
          aria-label={t.profile.displayNameLabel}
          disabled={saving}
          autoFocus
          className="flex-1 min-w-0 h-10 rounded-xl border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        />
        <button
          type="submit"
          disabled={saving}
          className="h-10 min-w-[40px] inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
          aria-label={t.common.save}
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <>
              <Check className="h-3.5 w-3.5" />
              <span className={compact ? "sr-only sm:not-sr-only" : ""}>{t.common.save}</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={cancelEditor}
          disabled={saving}
          className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-border bg-background text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          aria-label={t.common.cancel}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {emailDefault && draft.trim() !== emailDefault && (
        <div className={compact ? "flex justify-center" : ""}>
          <button
            type="button"
            onClick={() => {
              setDraft(emailDefault);
              setErr(null);
            }}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>
              {t.profile.useEmailDefault}: <strong className="font-semibold text-foreground">{emailDefault}</strong>
            </span>
          </button>
        </div>
      )}

      {err && (
        <p role="alert" className="text-[11px] font-medium text-red-600 dark:text-red-400">
          {err}
        </p>
      )}
    </form>
  );
}
