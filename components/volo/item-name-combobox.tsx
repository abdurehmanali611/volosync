"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronsUpDown, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandInput,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { storeApi } from "@/lib/api/store";
import { cn } from "@/lib/utils";

const CACHE_MS = 60_000;
let cache: { at: number; names: Promise<string[]> } | null = null;

/** Crystal names, shared by every combobox on the page for a minute. */
function loadCrystalNames(): Promise<string[]> {
  if (!cache || Date.now() - cache.at > CACHE_MS) {
    const names = storeApi
      .crystalNames()
      .then((response) => response.data)
      .catch(() => {
        cache = null;
        return [] as string[];
      });
    cache = { at: Date.now(), names };
  }
  return cache.names;
}

const normalise = (value: string) => value.trim().replace(/\s+/g, " ");

/**
 * Item name picker: choose a crystal name, or type a new one and use it anyway.
 * A name that is not a crystal name is proposed to Apex when the registration
 * is saved; it does not block anything.
 */
export function ItemNameCombobox({
  value,
  onChange,
  placeholder = "Select or type an item name",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [names, setNames] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    void loadCrystalNames().then((list) => {
      if (live) setNames(list);
    });
    return () => {
      live = false;
    };
  }, []);

  const typed = normalise(query);
  const known = (name: string) =>
    names.some((entry) => entry.toLowerCase() === name.toLowerCase());
  const filtered = useMemo(() => {
    const needle = typed.toLowerCase();
    return needle
      ? names.filter((name) => name.toLowerCase().includes(needle))
      : names;
  }, [names, typed]);
  const current = normalise(value);
  const isProposal = current !== "" && !known(current);

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-9 w-full justify-between gap-2 border-white/10 bg-white/[0.03] px-3 font-normal text-zinc-200 hover:bg-white/[0.06]"
        >
          <span className={cn("truncate text-left", !value && "text-zinc-500")}>
            {value || placeholder}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {isProposal ? (
              <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                New name
              </span>
            ) : null}
            <ChevronsUpDown className="size-3.5 opacity-50" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) min-w-64 border-white/10 bg-zinc-900 p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search or type a new name…"
            value={query}
            onValueChange={setQuery}
            onKeyDown={(event) => {
              if (event.key === "Enter" && typed && filtered.length === 0) {
                event.preventDefault();
                pick(typed);
              }
            }}
          />
          <CommandList>
            {filtered.length === 0 && !typed ? (
              <CommandEmpty>No crystal names yet. Type one to use it.</CommandEmpty>
            ) : null}
            {filtered.length > 0 ? (
              <CommandGroup heading="Crystal names">
                {filtered.map((name) => (
                  <CommandItem key={name} value={name} onSelect={() => pick(name)}>
                    <Check
                      className={cn(
                        "size-3.5 shrink-0",
                        current.toLowerCase() === name.toLowerCase()
                          ? "opacity-100"
                          : "opacity-0",
                      )}
                    />
                    <span className="truncate">{name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ) : null}
            {typed && !known(typed) ? (
              <CommandGroup heading="Not on the list">
                <CommandItem value={`use:${typed}`} onSelect={() => pick(typed)}>
                  <Lightbulb className="size-3.5 shrink-0 text-amber-300" />
                  <span className="truncate">Use &ldquo;{typed}&rdquo;</span>
                  <span className="ml-auto shrink-0 text-[10px] text-zinc-500">
                    proposed for approval
                  </span>
                </CommandItem>
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
