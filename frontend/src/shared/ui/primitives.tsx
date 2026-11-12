import type { ReactNode } from "react";

export const inputClass =
  "w-full min-w-0 rounded border border-foreground-950/18 bg-background-50 px-3 py-2 text-sm text-foreground-900 outline-none transition-colors placeholder:text-foreground-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500/15";

export const selectClass = `${inputClass} cursor-pointer pr-8`;

export const primaryButton =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded bg-primary-600 px-3.5 py-2 text-sm font-medium text-background-50 transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50";

export const ghostButton =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded border border-foreground-950/20 bg-background-50 px-3.5 py-2 text-sm text-foreground-700 transition-colors hover:border-foreground-950/40 hover:bg-background-100";

export const dangerButton =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded bg-primary-700 px-3.5 py-2 text-sm font-medium text-background-50 transition-colors hover:bg-primary-800";

export const iconButton =
  "flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-foreground-950/15 bg-background-50 text-foreground-600 transition-colors hover:border-primary-400 hover:text-primary-700";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 shrink-0 bg-primary-600" />
          <p className="font-label text-xs uppercase tracking-[0.3em] text-foreground-400">
            {eyebrow}
          </p>
        </div>
        <h1 className="mt-2 font-heading text-2xl text-foreground-950 md:text-[1.7rem]">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground-500">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
  bodyClassName = "",
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`rounded border border-foreground-950/15 bg-background-50 ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground-950/12 px-4 py-3.5 md:px-5">
          <div className="min-w-0">
            {title ? <h2 className="font-heading text-base text-foreground-950">{title}</h2> : null}
            {subtitle ? <p className="mt-1 text-xs text-foreground-500">{subtitle}</p> : null}
          </div>
          {action}
        </header>
      )}
      <div className={bodyClassName || "px-4 py-4 md:px-5"}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  unit,
  hint,
  icon,
  tone = "primary",
}: {
  label: string;
  value: string;
  unit?: string;
  hint: string;
  icon: string;
  tone?: "primary" | "accent" | "secondary" | "foreground";
}) {
  const toneMap: Record<string, string> = {
    primary: "bg-primary-50 text-primary-700",
    accent: "bg-accent-50 text-accent-800",
    secondary: "bg-secondary-50 text-secondary-700",
    foreground: "bg-background-100 text-foreground-700",
  };
  return (
    <div className="rounded border border-foreground-950/15 bg-background-50 p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs text-foreground-500">{label}</p>
        <span className={`flex h-7 w-7 items-center justify-center rounded ${toneMap[tone]}`}>
          <i aria-hidden="true" className={`${icon} text-sm leading-none`} />
        </span>
      </div>
      <p className="mt-3 flex items-baseline gap-1 font-heading text-2xl text-foreground-950">
        {value}
        {unit ? <span className="text-sm text-foreground-500">{unit}</span> : null}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-foreground-500">{hint}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded border border-dashed border-foreground-950/20 px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center border border-foreground-950/15 bg-background-100 text-foreground-400">
        <i aria-hidden="true" className={`${icon} text-xl leading-none`} />
      </span>
      <p className="mt-4 font-heading text-base text-foreground-800">{title}</p>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-foreground-500">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export { Modal } from "./modal";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-medium text-foreground-700">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-foreground-500">{hint}</span> : null}
    </label>
  );
}
