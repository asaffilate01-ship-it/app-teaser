import { useEffect, useState } from "react";
import { Check, Search, type LucideIcon } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { workspaceSearchKeywords } from "@/lib/workspace-navigation";

export function WorkspaceLauncher<T extends string>({
  sections,
  current,
  onChange,
  keyboardShortcut = false,
}: {
  sections: { label: string; items: Array<readonly [T, LucideIcon, string]> }[];
  current: T;
  onChange: (value: T) => void;
  keyboardShortcut?: boolean;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!keyboardShortcut || open) return;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "k"
      )
        return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyboardShortcut, open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-ring lg:w-full lg:justify-start"
          aria-label="Find a workspace section"
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Find section</span>
          {keyboardShortcut && (
            <kbd className="ml-auto hidden text-[10px] text-muted-foreground lg:inline">
              Ctrl/⌘ K
            </kbd>
          )}
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-md gap-3 overflow-hidden rounded-2xl border-border bg-card p-4">
        <DialogHeader className="pr-12 text-left">
          <DialogTitle>Go to workspace section</DialogTitle>
          <DialogDescription>
            Search by section or cricket task. Only available destinations are listed.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <Command
            label="Workspace destinations"
            className="rounded-xl border border-border bg-card"
          >
            <CommandInput placeholder="Try fixtures, fees or camera" aria-label="Search sections" />
            <CommandList className="max-h-[min(50dvh,24rem)] overscroll-contain p-1">
              <CommandEmpty>No available section matches your search.</CommandEmpty>
              {sections.map((group) => (
                <CommandGroup key={group.label} heading={group.label}>
                  {group.items.map(([id, Icon, label]) => (
                    <CommandItem
                      key={id}
                      value={id}
                      keywords={workspaceSearchKeywords(id, label, group.label)}
                      onSelect={() => {
                        setOpen(false);
                        onChange(id);
                      }}
                      className="min-h-12 cursor-pointer rounded-lg px-3 data-[selected=true]:bg-primary/10 data-[selected=true]:text-foreground"
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 flex-1">{label}</span>
                      {current === id && (
                        <span className="flex shrink-0 items-center gap-1 text-xs">
                          <Check className="size-4" aria-hidden="true" /> Current
                        </span>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        )}
      </DialogContent>
    </Dialog>
  );
}
