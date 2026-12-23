import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, BadgeCheck, Eye, EyeOff, LockKeyhole, type LucideIcon } from "lucide-react";
import { useMemo, useState, type InputHTMLAttributes, type ReactNode } from "react";

export type Notice = { kind: "success" | "error"; message: string } | null;
type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon: LucideIcon;
  error?: string;
  trailing?: ReactNode;
};

export function Field({ label, icon: Icon, error, trailing, className = "", ...inputProps }: FieldProps) {
  return (
    <div className={`field ${error ? "field--error" : ""} ${className}`}>
      <label htmlFor={inputProps.id}>{label}</label>
      <div className="field__control">
        <Icon className="field__icon" size={17} strokeWidth={1.7} aria-hidden="true" />
        <input aria-invalid={Boolean(error)} aria-describedby={error ? `${inputProps.id}-error` : undefined} {...inputProps} />
        {trailing}
      </div>
      {error && <span className="field__error" id={`${inputProps.id}-error`} role="alert">{error}</span>}
    </div>
  );
}

export function PasswordField(props: Omit<FieldProps, "icon" | "type" | "trailing">) {
  const [visible, setVisible] = useState(false);
  const ToggleIcon = visible ? EyeOff : Eye;
  return (
    <Field
      {...props}
      icon={LockKeyhole}
      type={visible ? "text" : "password"}
      trailing={
        <button
          className="field__toggle"
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          aria-pressed={visible}
        >
          <ToggleIcon size={17} strokeWidth={1.7} />
        </button>
      }
    />
  );
}

export function NoticeBox({ notice }: { notice: Notice }) {
  const reduceMotion = useReducedMotion();
  if (!notice) return null;
  const Icon = notice.kind === "success" ? BadgeCheck : LockKeyhole;
  return (
    <motion.div
      className={`notice notice--${notice.kind}`}
      role={notice.kind === "error" ? "alert" : "status"}
      aria-live="polite"
      initial={reduceMotion ? false : { opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.24 }}
    >
      <Icon size={18} strokeWidth={1.8} />
      <span>{notice.message}</span>
    </motion.div>
  );
}

export function SubmitButton({ children, busy }: { children: ReactNode; busy: boolean }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      className="submit-button"
      type="submit"
      disabled={busy}
      whileHover={busy || reduceMotion ? undefined : { y: -2 }}
      whileTap={busy || reduceMotion ? undefined : { scale: 0.99 }}
      transition={{ type: "spring", stiffness: 440, damping: 26 }}
    >
      <span>{busy ? "Veuillez patienter…" : children}</span>
      {busy ? <span className="button-spinner" aria-hidden="true" /> : <ArrowRight size={17} strokeWidth={1.8} />}
    </motion.button>
  );
}

export function PasswordStrength({ password }: { password: string }) {
  const score = useMemo(() => {
    if (!password) return 0;
    return [
      password.length >= 12,
      /[a-z]/.test(password) && /[A-Z]/.test(password),
      /\d/.test(password),
      /[^A-Za-z0-9]/.test(password),
    ].filter(Boolean).length;
  }, [password]);
  const labels = ["", "À renforcer", "Correct", "Robuste", "Très robuste"];
  return (
    <div className="strength" aria-live="polite">
      <div className="strength__bars" data-score={score}>{[0, 1, 2, 3].map((bar) => <span key={bar} />)}</div>
      {password && <span className="strength__label">{labels[score]}</span>}
    </div>
  );
}

