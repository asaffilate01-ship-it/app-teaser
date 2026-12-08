import type { LucideIcon } from "lucide-react";
import { MoreHorizontal } from "lucide-react";
import { WorkspaceLauncher } from "@/components/WorkspaceLauncher";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { groupWorkspaceNavigation, type NavigationGroup } from "@/lib/workspace-navigation";

/**
 * Role-aware shortcuts, grouped desktop destinations and a tablet section selector.
 * Navigation only reorganises supplied destinations; route and data permissions remain unchanged.
 */
export function SectionNavigation<T extends string>({
  label,
  value,
  onChange,
  items,
  mobilePrimary,
  groups,
  layout = "pills",
  keyboardShortcut = false,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  items: Array<readonly [T, LucideIcon, string]>;
  mobilePrimary?: readonly T[];
  groups?: readonly NavigationGroup<T>[];
  /** "rail" renders a sticky vertical side menu on large screens. */
  layout?: "pills" | "rail";
  keyboardShortcut?: boolean;
}) {
  const { primary, secondary } = groupWorkspaceNavigation(items, groups ?? [], mobilePrimary);
  const sections = [
    ...(primary.length ? [{ label: "Quick access", items: primary }] : []),
    ...secondary,
  ];
  const currentLabel = items.find(([id]) => id === value)?.[2] ?? label;
  const moreSelected = secondary.some((group) => group.items.some(([id]) => id === value));
  const desktopItem = ([key, Icon, text]: (typeof items)[number]) => (
    <button
      key={key}
      type="button"
      aria-current={value === key ? "page" : undefined}
      className="workspace-nav-item"
      onClick={() => onChange(key)}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 text-left">{text}</span>
    </button>
  );

  return (
    <div className="workspace-nav">
      <div className="flex flex-wrap items-center justify-between gap-2 lg:px-2 lg:pb-3">
        <div className="min-w-0 flex-1 lg:hidden">
          <p className="text-xs font-semibold text-muted-foreground">Workspace</p>
          <p className="text-sm font-bold text-foreground">{currentLabel}</p>
        </div>
        {groups ? (
          <select
            aria-label={label}
            value={items.some(([id]) => id === value) ? value : ""}
            className="scorer-input hidden min-h-11 max-w-[14rem] md:block lg:hidden"
            onChange={(event) => {
              const selected = items.find(([id]) => id === event.target.value);
              if (selected) onChange(selected[0]);
            }}
          >
            {!items.some(([id]) => id === value) && (
              <option value="" disabled>
                Choose section
              </option>
            )}
            {sections.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.items.map(([id, , text]) => (
                  <option key={id} value={id}>
                    {text}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        ) : null}
        <WorkspaceLauncher
          sections={sections}
          current={value}
          onChange={onChange}
          keyboardShortcut={keyboardShortcut}
        />
      </div>
      <nav
        aria-label={label}
        style={
          layout === "rail"
            ? { maxHeight: "calc(100dvh - var(--criclume-header-height, 6rem) - 5rem)" }
            : undefined
        }
        className={
          layout === "rail" ? "workspace-rail hidden lg:flex" : "hidden flex-wrap gap-2 lg:flex"
        }
      >
        {layout === "rail" && groups
          ? sections.map((group) => (
              <div
                key={group.label}
                role="group"
                aria-label={group.label}
                className="workspace-nav-group"
              >
                <p className="workspace-nav-heading">{group.label}</p>
                {group.items.map(desktopItem)}
              </div>
            ))
          : items.map(desktopItem)}
      </nav>
      <nav aria-label={`${label} quick navigation`} className="app-tabbar lg:hidden">
        <div className="mx-auto flex max-w-lg items-stretch justify-around gap-1">
          {primary.map(([key, Icon, text]) => (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key)}
              aria-current={value === key ? "page" : undefined}
              aria-label={text}
              className={`app-tab ${value === key ? "app-tab-active" : ""}`}
            >
              <span className="app-tab-icon">
                <Icon className="size-5 shrink-0" aria-hidden="true" />
              </span>
              <span className="max-w-full truncate">
                {text === "Analysis room" ? "Analysis" : text}
              </span>
            </button>
          ))}
          {secondary.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-current={moreSelected ? "page" : undefined}
                  aria-label={
                    moreSelected
                      ? `More sections, viewing ${currentLabel}`
                      : "More workspace sections"
                  }
                  className={`app-tab ${moreSelected ? "app-tab-active" : ""}`}
                >
                  <span className="app-tab-icon">
                    <MoreHorizontal className="size-5" aria-hidden="true" />
                  </span>
                  <span>More</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side="top"
                align="end"
                sideOffset={12}
                className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl border-border bg-card p-2 text-foreground"
              >
                {secondary.map((group) => (
                  <DropdownMenuGroup key={group.label}>
                    <DropdownMenuLabel className="text-xs text-muted-foreground">
                      {group.label}
                    </DropdownMenuLabel>
                    {group.items.map(([key, Icon, text]) => (
                      <DropdownMenuItem
                        key={key}
                        onSelect={() => onChange(key)}
                        className={`min-h-12 gap-3 rounded-lg px-3 text-sm ${
                          value === key ? "bg-primary/10 font-bold text-foreground" : ""
                        }`}
                      >
                        <Icon className="size-5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1 whitespace-normal">{text}</span>
                        {value === key && <span className="ml-auto text-xs">Selected</span>}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </nav>
    </div>
  );
}
