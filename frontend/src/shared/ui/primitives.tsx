import type { ReactNode } from "react";

export const inputClass =
  "w-full min-w-0 rounded border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/15";

export const selectClass = `${inputClass} cursor-pointer truncate whitespace-nowrap pr-8`;

export const primaryButton =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50";

export const ghostButton =
  "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded border border-border bg-background px-3.5 py-2 text-sm text-foreground transition-colors hover:border-foreground/40 hover:bg-muted";

export const dangerButton = primaryButton;

export const iconButton =
  "flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-border bg-background text-muted-foreground transition-colors hover:border-primary/35 hover:text-primary";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 shrink-0 bg-primary" />
          <p className="font-label text-xs uppercase tracking-[0.3em] text-muted-foreground">
            {eyebrow}
          </p>
        </div>
        <h1 className="mt-2 font-heading text-2xl text-foreground md:text-[1.7rem]">{title}</h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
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
    <section className={`rounded border border-border bg-background ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 md:px-5">
          <div className="min-w-0">
            {title ? <h2 className="font-heading text-base text-foreground">{title}</h2> : null}
            {subtitle ? <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p> : null}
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
    primary: "bg-primary/10 text-primary",
    accent: "bg-notice/10 text-notice",
    secondary: "bg-muted text-muted-foreground",
    foreground: "bg-muted text-foreground",
  };
  return (
    <div className="rounded border border-border bg-background p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs text-muted-foreground">{label}</p>
        <span className={`flex h-7 w-7 items-center justify-center rounded ${toneMap[tone]}`}>
          <i aria-hidden="true" className={`${icon} text-sm leading-none`} />
        </span>
      </div>
      <p className="mt-3 flex items-baseline gap-1 font-heading text-2xl text-foreground">
        {value}
        {unit ? <span className="text-sm text-muted-foreground">{unit}</span> : null}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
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
    <div className="flex flex-col items-center justify-center rounded border border-dashed border-border px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center border border-border bg-muted text-muted-foreground">
        <i aria-hidden="true" className={`${icon} text-xl leading-none`} />
      </span>
      <p className="mt-4 font-heading text-base text-foreground">{title}</p>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground">{description}</p>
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
      <span className="mb-1.5 block text-xs font-medium text-foreground">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}
