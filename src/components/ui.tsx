/**
 * The app's visual vocabulary: semantic tokens from globals.css (surface,
 * border, muted, blue accent family, success/warning/danger status colors).
 * Controls sit on `bg-surface-input` at text-base — 16px keeps iOS Safari
 * from zooming on focus — with ≥44px touch targets (h-11/size-11) and
 * focus-visible rings. `currentColor` blends survive only as hover washes
 * on neutral elements. Numbers are mono.
 */

import Link from "next/link";
import { ArrowLeftIcon } from "@/components/icons";
import { parseNumberField } from "@/lib/math";

/** The keyboard focus treatment for every hand-rolled interactive element —
 *  never a bare `outline-none`. */
export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60";

/** Base classes for text controls. `size="sm"` is h-9 for dense desktop
 *  cells; every `sm` control (here, Button, IconButton) grows back to 44px
 *  under `pointer-coarse`, so touch screens always get full targets. */
const inputClass =
  "rounded-md border border-border-strong bg-surface-input text-base " +
  "text-foreground placeholder:text-muted/70 focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:border-accent";

const inputSize = {
  md: "h-11 px-3",
  sm: "h-9 pointer-coarse:h-11 px-2",
} as const;

type ControlSize = keyof typeof inputSize;

export function Input({
  size = "md",
  align,
  className = "",
  ...props
}: Omit<React.ComponentProps<"input">, "size"> & {
  size?: ControlSize;
  align?: "right";
}) {
  return (
    <input
      {...props}
      className={`${inputClass} ${inputSize[size]} ${
        align === "right" ? "text-right font-mono" : ""
      } ${className}`}
    />
  );
}

/** Multi-line text — notes and cues. One line tall when empty, like an
 *  Input, and grows with what's typed (`field-sizing: content`) up to a
 *  scrolling cap; a browser without it gets two fixed rows and a drag
 *  handle. */
export function Textarea({ className = "", rows = 2, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      rows={rows}
      {...props}
      className={`${inputClass} field-sizing-content max-h-60 min-h-11 resize-y px-3 py-2.5 leading-snug supports-[field-sizing:content]:resize-none ${className}`}
    />
  );
}

/** Numeric field: null-safe value/onChange, decimal keypad on touch.
 *  `integer` is for counts — reps, sets, seconds, feet, watts, rpm: the digit
 *  keypad, and a typed fraction is dropped as it is entered. Those columns
 *  are whole numbers; one "8.5" used to fail the save of the whole set list. */
export function NumberInput({
  value,
  onChange,
  min,
  step,
  integer = false,
  size = "md",
  placeholder,
  className = "w-20",
  ariaLabel,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  step?: number;
  integer?: boolean;
  size?: ControlSize;
  placeholder?: string;
  className?: string;
  /** Accessible name when no wrapping <label> provides one. */
  ariaLabel?: string;
}) {
  return (
    <input
      type="number"
      aria-label={ariaLabel}
      inputMode={integer ? "numeric" : "decimal"}
      value={value ?? ""}
      min={min}
      step={step}
      placeholder={placeholder}
      onChange={(e) => onChange(parseNumberField(e.target.value, integer))}
      // Native spinners are hidden — they'd eat the narrow field's width, and
      // every numeric flow has its own +/- steppers or touch keypad.
      className={`${inputClass} ${inputSize[size]} text-right font-mono [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${className}`}
    />
  );
}

/** NumberInput flanked by −/+ steppers — the iPad-friendly way to nudge
 *  prescriptions (sets, reps, rest) and the active set's load (step from
 *  `weightStep`). Typing stays available; only the buttons clamp. */
export function StepperInput({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  integer = false,
  size = "md",
  className = "w-20",
  wrapperClassName = "",
  label,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  /** A count (reps, seconds…): whole numbers only — see NumberInput. */
  integer?: boolean;
  size?: ControlSize;
  /** The input's classes (width). */
  className?: string;
  /** The −/input/+ row's classes — e.g. `w-full` with an input of `flex-1`
   *  to stretch the stepper across its cell. */
  wrapperClassName?: string;
  /** What's being stepped — "weight" gives "Decrease weight" etc. */
  label?: string;
}) {
  function nudge(direction: 1 | -1) {
    const next = value === null ? min : value + direction * step;
    onChange(Math.min(max ?? Infinity, Math.max(min, next)));
  }
  return (
    <div className={`flex items-center gap-1 ${wrapperClassName}`}>
      <IconButton
        size={size}
        className="shrink-0"
        onClick={() => nudge(-1)}
        disabled={value !== null && value <= min}
        aria-label={label ? `Decrease ${label}` : "Decrease"}
      >
        −
      </IconButton>
      <NumberInput
        value={value}
        onChange={onChange}
        min={min}
        step={step}
        integer={integer}
        size={size}
        className={className}
        ariaLabel={label}
      />
      <IconButton
        size={size}
        className="shrink-0"
        onClick={() => nudge(1)}
        disabled={max !== undefined && value !== null && value >= max}
        aria-label={label ? `Increase ${label}` : "Increase"}
      >
        +
      </IconButton>
    </div>
  );
}

export function Select({
  size = "md",
  className = "",
  ...props
}: Omit<React.ComponentProps<"select">, "size"> & { size?: ControlSize }) {
  return (
    <select
      {...props}
      className={`${inputClass} select-chevron ${size === "md" ? "h-11 pl-3 pr-9" : "h-9 pointer-coarse:h-11 pl-2 pr-8"} ${className}`}
    />
  );
}

/** Styled checkbox: sr-only native input (forms, form-state selectors, and
 *  label-click toggling all keep working) behind an accent-filled box with an
 *  animated check. CSS-only, so it renders from server components. */
export function Checkbox({
  className = "",
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "size">) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <input type="checkbox" {...props} className="peer sr-only" />
      <span
        aria-hidden
        className="flex size-6 cursor-pointer items-center justify-center rounded-md border-2 border-border-strong bg-surface-input text-transparent transition-colors duration-150 peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-fg peer-focus-visible:ring-2 peer-focus-visible:ring-accent/60 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
      >
        <svg
          width={14}
          height={14}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 12.5l5.5 5.5L20 6.5" />
        </svg>
      </span>
    </span>
  );
}

/** Labeled control wrapper. */
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] uppercase tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}

const buttonVariant = {
  /* Warm-accent outline: the "do the thing" button — one per view, pops. */
  primary:
    "border border-accent-warm/60 text-accent-warm-text hover:bg-accent-warm/10",
  secondary: "border border-border-strong bg-surface hover:bg-current/5",
  ghost: "text-muted hover:text-foreground hover:bg-current/5",
  danger: "border border-danger/40 text-danger-text hover:bg-danger/10",
} as const;

export type ButtonVariant = keyof typeof buttonVariant;

const buttonBase =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md font-semibold " +
  `${FOCUS_RING} ` +
  "focus-visible:ring-offset-2 focus-visible:ring-offset-background " +
  "disabled:opacity-50 disabled:pointer-events-none";

/** Button look for a Link that navigates — same classes as <Button>. */
export function buttonClass(variant: ButtonVariant = "secondary", size: "md" | "sm" = "md"): string {
  return `${buttonBase} ${buttonVariant[variant]} ${
    size === "md" ? "min-h-11 px-4 text-sm" : "min-h-9 pointer-coarse:min-h-11 px-3 text-xs"
  }`;
}

export function Button({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: React.ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: "md" | "sm";
}) {
  return (
    <button {...props} type={type} className={`${buttonClass(variant, size)} ${className}`} />
  );
}

/** Square button for steppers, remove-✕, arrows. md = 44px touch target;
 *  sm is 36px with a mouse (dense rows), 44px on touch screens. */
export function IconButton({
  variant = "secondary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: React.ComponentProps<"button"> & { variant?: ButtonVariant; size?: "md" | "sm" }) {
  return (
    <button
      {...props}
      type={type}
      className={`${buttonBase} ${buttonVariant[variant]} ${
        size === "md" ? "size-11 text-lg" : "size-9 pointer-coarse:size-11 text-base"
      } ${className}`}
    />
  );
}

export function Card({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border border-border bg-surface p-4 ${className}`}>
      {children}
    </div>
  );
}

/** Standard page wrapper — bottom padding clears the mobile tab bar. */
export function PageShell({
  className = "max-w-5xl",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <main className={`mx-auto w-full px-4 py-6 pb-24 sm:px-6 sm:py-10 md:pb-10 ${className}`}>
      {children}
    </main>
  );
}

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  /** Optional control (e.g. a create form) rendered flex-end in the header. */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-10">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-border pb-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Standard mobile-safe wrapper for wide tables — full-bleed scroll on phones. */
export function TableScroll({ children }: { children: React.ReactNode }) {
  return <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">{children}</div>;
}

/** Summary row for a `<details className="group">` disclosure — pair with
 *  `<Caret />` as its first child. `extra` carries the padding/rounding that
 *  differs per context. */
export function summaryClass(extra = "px-4 py-2"): string {
  return `flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 hover:bg-current/5 [&::-webkit-details-marker]:hidden ${extra}`;
}

/** Open/closed indicator for disclosure summaries — CSS-only via group-open. */
export function Caret() {
  return (
    <>
      <span className="text-[10px] text-muted group-open:hidden">▸</span>
      <span className="hidden text-[10px] text-muted group-open:inline">▾</span>
    </>
  );
}

/** The app's selected/unselected chip-button vocabulary — tabs, filters,
 *  person switchers. Selected is an outline and accent text, never a tinted
 *  fill (fills washed the text out, worst in dark mode). The border is always
 *  there, transparent when unselected, so selecting never shifts the layout;
 *  it is a border rather than a ring so it can't clash with the focus ring. */
export function chipClass(selected: boolean, extra = "min-h-11 px-3 text-xs"): string {
  return `inline-flex cursor-pointer items-center gap-1.5 rounded-md border ${FOCUS_RING} ${extra} ${
    selected
      ? "border-accent font-semibold text-accent-text"
      : "border-transparent text-muted hover:bg-current/5 hover:text-foreground"
  }`;
}

/** A page's view switcher: link chips, the current one marked for screen
 *  readers. Scrolls sideways on narrow screens instead of wrapping. */
export function ChipTabs({
  label,
  tabs,
  className = "",
}: {
  /** The nav's accessible name, e.g. "Library view". */
  label: string;
  tabs: readonly { href: string; label: string; current: boolean; icon?: React.ReactNode }[];
  className?: string;
}) {
  return (
    <nav aria-label={label} className={`-mx-4 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0 ${className}`}>
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.current ? "page" : undefined}
          className={chipClass(tab.current, "min-h-11 shrink-0 px-3 text-sm sm:px-4")}
        >
          {tab.icon}
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** An aria-pressed toggle — RPE/feel pickers, band-role and equipment chips,
 *  food categories. `extra` carries size and rounding. */
export function toggleChipClass(
  pressed: boolean,
  extra = "min-h-11 rounded-md px-3 text-xs",
): string {
  return `cursor-pointer border disabled:cursor-default ${FOCUS_RING} ${extra} ${
    pressed
      ? "border-accent bg-surface font-semibold text-accent-text"
      : "border-border-strong bg-surface text-muted hover:text-foreground"
  }`;
}

/** The small "← Back" chip at the top of focused pages. */
export const backLinkClass = chipClass(false, "min-h-9 pointer-coarse:min-h-11 px-2.5 text-xs");

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={backLinkClass}>
      <ArrowLeftIcon size={14} /> {children}
    </Link>
  );
}

const dotSize = {
  sm: "size-2.5",
  md: "size-3",
  lg: "size-3.5",
} as const;

/** Identity dot — person card colors and muscle-group hues. Renders nothing
 *  when there's no color, so call sites don't need the `color &&` dance. */
export function ColorDot({
  color,
  size = "sm",
  title,
}: {
  color: string | null | undefined;
  size?: keyof typeof dotSize;
  title?: string;
}) {
  if (!color) return null;
  return (
    <span
      className={`${dotSize[size]} shrink-0 rounded-full`}
      style={{ backgroundColor: color }}
      title={title}
    />
  );
}

/** A skipped set, wherever sets are listed: muted and struck through. */
export const SKIPPED_SET_CLASS = "text-muted line-through decoration-current/40";

/** Recap line treatment for a logged set: completed dims slightly, a skipped
 *  set is struck through — same reading on the session page and the
 *  recent-workouts accordion. */
export function recapSetClass(completed: boolean): string {
  return completed ? "opacity-80" : SKIPPED_SET_CLASS;
}

/** Border tint for person-colored blocks (the recap) — one blend everywhere. */
export function clientBorderStyle(color: string | null): React.CSSProperties | undefined {
  return color
    ? { borderColor: `color-mix(in oklab, ${color} 50%, var(--border))` }
    : undefined;
}

/** A person's live workout card (board card, solo runner), with `border-2`:
 *  wrapped in their own colour at full strength, so who is who reads at a
 *  glance. `ready` (their rest ran out) doubles the frame in the same colour;
 *  never the accent, which one client colour equals. No colour: the strong
 *  border, and the accent for ready. */
export function clientCardStyle(color: string | null, ready = false): React.CSSProperties {
  return {
    borderColor: color ?? "var(--border-strong)",
    boxShadow: ready ? `0 0 0 2px ${color ?? "var(--accent)"}` : undefined,
  };
}

export function Th({ children, numeric }: { children: React.ReactNode; numeric?: boolean }) {
  return (
    <th
      className={`py-2 pr-3 text-xs font-semibold uppercase tracking-wide text-muted ${
        numeric ? "text-right" : ""
      }`}
    >
      {children}
    </th>
  );
}

export function Td({ children, numeric }: { children: React.ReactNode; numeric?: boolean }) {
  return (
    <td className={`py-2 pr-3 ${numeric ? "text-right font-mono text-xs" : ""}`}>
      {children}
    </td>
  );
}

export function Stat({
  label,
  value,
  valueClassName = "",
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className={`font-mono text-xs ${valueClassName}`}>{value}</dd>
    </div>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-xs leading-relaxed text-muted">{children}</p>;
}

/** Inline action-failure message — always paired with the failing control.
 *  Renders nothing without a message, so call sites can pass `error` as is. */
export function ErrorText({ children }: { children: React.ReactNode }) {
  if (children === null || children === undefined || children === "") return null;
  // role="alert": a failure that appears after a tap is announced, not just
  // painted.
  return (
    <span role="alert" className="text-xs font-semibold text-danger-text">
      {children}
    </span>
  );
}

// Fills are translucent, so a tag lifts off whatever row it sits on. (An
// opaque accent tint mixed against --surface sank into the lighter
// collapsed rows in dark mode; supersets wear an outlined SupersetBadge.)
const TAG_TONE = {
  neutral: "bg-current/10",
  success: "bg-success/15 text-success-text",
  warning: "bg-warning/15 text-warning-text",
} as const;

/** A small bold tag on a light fill — "warm-up", "PR", a stall.
 *  Tags are the one place a tinted fill is allowed (never selection or
 *  state); the word carries the meaning, the tone only reinforces it. */
export function Tag({
  tone = "neutral",
  size = "xs",
  title,
  children,
}: {
  tone?: keyof typeof TAG_TONE;
  /** xs = 11px (beside a heading), sm = 12px (beside mono numbers). */
  size?: "xs" | "sm";
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      title={title}
      className={`rounded px-1.5 py-0.5 font-semibold ${size === "xs" ? "text-[11px]" : "text-xs"} ${TAG_TONE[tone]}`}
    >
      {children}
    </span>
  );
}

/** Small inline tag — modality names, statuses, "trainer". */
export function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded bg-current/10 px-1.5 py-0.5 text-xs font-normal">
      {children}
    </span>
  );
}

/** Shown while the database tables don't exist yet. */
export function SeedBanner() {
  return (
    <p className="mb-6 rounded-md border border-border bg-surface px-3 py-2 text-xs text-muted">
      Running read-only from seed data — the Supabase tables don&apos;t exist
      yet. Run supabase/schema.sql in the Supabase SQL editor, then add people
      at{" "}
      <a href="/users" className="text-accent-text underline">
        /users
      </a>
      . Saving anything will fail until then.
    </p>
  );
}
