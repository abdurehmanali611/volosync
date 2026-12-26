"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronsUpDown,
  Hash,
  MapPin,
  Phone,
  Truck,
} from "lucide-react";
import { api, type RegisteredSupplier } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export type SupplierChoice = {
  supplier_name: string;
  supplier_phone: string;
  supplier_address: string;
  supplier_tin: string;
};

export function SupplierPicker({
  value,
  onChange,
}: {
  value: SupplierChoice;
  onChange: (next: SupplierChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<RegisteredSupplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .suppliers()
      .then((response) => {
        if (!active) return;
        setSuppliers(response.data);
        setFailed(false);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selected = useMemo(() => {
    const match = suppliers.find(
      (row) => row.name.toLowerCase() === value.supplier_name.trim().toLowerCase(),
    );
    if (match) return match;
    if (!value.supplier_name.trim()) return null;
    return {
      id: 0,
      name: value.supplier_name,
      address: value.supplier_address,
      phone: value.supplier_phone,
      tin: value.supplier_tin,
    };
  }, [suppliers, value]);
  const savedOnly = Boolean(selected && selected.id === 0);

  function choose(row: RegisteredSupplier) {
    onChange({
      supplier_name: row.name,
      supplier_phone: row.phone,
      supplier_address: row.address,
      supplier_tin: row.tin,
    });
    setOpen(false);
  }

  return (
    <div className="space-y-3">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={loading || failed || (suppliers.length === 0 && !selected)}
            className={cn(
              "h-11 w-full justify-between gap-2 rounded-xl border px-3 font-normal",
              selected
                ? "border-sky-400/35 bg-sky-400/10 text-white hover:bg-sky-400/15"
                : "border-white/10 bg-white/[0.03] text-zinc-400 hover:bg-white/[0.06]",
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-lg",
                  selected
                    ? "bg-sky-400/20 text-sky-200"
                    : "bg-white/5 text-zinc-500",
                )}
              >
                <Truck className="size-3.5" />
              </span>
              <span className="truncate text-left">
                {loading
                  ? "Loading suppliers…"
                  : selected?.name ||
                    (suppliers.length
                      ? "Choose a registered supplier"
                      : "No suppliers registered yet")}
              </span>
            </span>
            <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-(--radix-popover-trigger-width) border-sky-400/20 bg-[#10101a] p-0 shadow-[0_24px_60px_-28px_rgba(56,189,248,0.55)]"
        >
          <Command>
            <CommandInput placeholder="Search name, phone or TIN…" />
            <CommandList>
              <CommandEmpty>No supplier matches that search.</CommandEmpty>
              <CommandGroup>
                {suppliers.map((row) => {
                  const active = selected?.id === row.id;
                  return (
                    <CommandItem
                      key={row.id}
                      value={`${row.name} ${row.address} ${row.phone} ${row.tin}`}
                      onSelect={() => choose(row)}
                      className="items-start gap-2 py-2"
                    >
                      <Check
                        className={cn(
                          "mt-0.5 size-3.5 shrink-0 text-sky-300",
                          active ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-zinc-100">
                          {row.name}
                        </span>
                        <span className="block truncate text-[11px] text-zinc-500">
                          {row.address}
                          {row.phone ? ` · ${row.phone}` : ""}
                        </span>
                      </span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {failed ? (
        <p className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">
          Suppliers could not be loaded. Refresh and try again.
        </p>
      ) : null}
      {!failed && !loading && suppliers.length === 0 && !selected ? (
        <p className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
          The manager has not registered a supplier yet. Ask them to add suppliers
          in Inventory, then come back to register stock.
        </p>
      ) : null}
      {savedOnly ? (
        <p className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
          This batch still carries {selected?.name}. Choose a registered supplier to
          replace it.
        </p>
      ) : null}

      {selected ? (
        <div className="grid gap-2 sm:grid-cols-3">
          <DetailChip
            icon={MapPin}
            label="Address"
            value={selected.address}
            tone="sky"
          />
          <DetailChip
            icon={Phone}
            label="Phone"
            value={selected.phone || "Not recorded"}
            tone="emerald"
          />
          <DetailChip
            icon={Hash}
            label="TIN"
            value={selected.tin || "Not recorded"}
            tone="amber"
          />
        </div>
      ) : null}
    </div>
  );
}

function DetailChip({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof MapPin;
  label: string;
  value: string;
  tone: "sky" | "emerald" | "amber";
}) {
  const tones = {
    sky: "border-sky-400/25 bg-sky-400/10 text-sky-100",
    emerald: "border-emerald-400/25 bg-emerald-400/10 text-emerald-100",
    amber: "border-amber-400/25 bg-amber-400/10 text-amber-100",
  };
  const icons = {
    sky: "text-sky-300",
    emerald: "text-emerald-300",
    amber: "text-amber-300",
  };
  return (
    <div className={cn("rounded-xl border px-3 py-2", tones[tone])}>
      <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] uppercase opacity-80">
        <Icon className={cn("size-3", icons[tone])} />
        {label}
      </p>
      <p className="mt-1 truncate text-xs">{value}</p>
    </div>
  );
}
