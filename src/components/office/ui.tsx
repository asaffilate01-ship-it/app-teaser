import type { ReactNode } from "react";
import type { PlatformRole } from "@/lib/platform";
import type { ClubOfficeData } from "@/lib/club-office-cloud";
import type { PlatformDashboardData } from "@/lib/platform-cloud";

export interface OfficeProps {
  organisationId: string;
  role: PlatformRole;
  data: ClubOfficeData;
  club: PlatformDashboardData;
  /** Runs a change, shows a message and reloads. Resolves false when the database refused it. */
  act: (action: () => Promise<void>, done?: string) => Promise<boolean>;
}

export function OfficeCard({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="office-card">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3>{title}</h3>
          {description && <p className="office-meta mt-0.5">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function OfficeField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="office-label">{label}</span>
      {children}
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="office-meta rounded-xl border border-dashed border-border p-4 text-center">
      {children}
    </p>
  );
}

export function Pill({
  tone,
  children,
}: {
  tone?: "good" | "warn" | "bad" | undefined;
  children: ReactNode;
}) {
  return <span className={`office-pill ${tone ? `office-pill-${tone}` : ""}`}>{children}</span>;
}
