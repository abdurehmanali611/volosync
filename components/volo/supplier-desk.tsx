"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  Hash,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/app/StoreItems/data-table";
import {
  managerApi,
  type SupplierInput,
  type SupplierRecord,
} from "@/lib/api/manager";
import { Panel } from "@/components/volo/kit";
import { PhoneField } from "@/components/volo/phone-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type DraftRow = SupplierInput & { key: string };

const ROW_TONES = [
  "from-sky-400/20 via-cyan-400/5 to-transparent border-sky-400/25",
  "from-violet-400/20 via-fuchsia-400/5 to-transparent border-violet-400/25",
  "from-amber-400/20 via-orange-400/5 to-transparent border-amber-400/25",
  "from-emerald-400/20 via-teal-400/5 to-transparent border-emerald-400/25",
];

function blankRow(): DraftRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: "",
    address: "",
    phone: "",
    tin: "",
  };
}

export function SupplierDesk() {
  const [rows, setRows] = useState<DraftRow[]>([blankRow()]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<SupplierRecord | null>(null);
  const [editForm, setEditForm] = useState<SupplierInput>({
    name: "",
    address: "",
    phone: "",
    tin: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [removing, setRemoving] = useState<SupplierRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await managerApi.suppliers();
      setSuppliers(response.data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not load suppliers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const columns = useMemo<ColumnDef<SupplierRecord>[]>(
    () => [
      {
        id: "Name",
        accessorFn: (row) => `${row.name} ${row.address} ${row.phone} ${row.tin}`,
        header: "Name",
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-sky-400/25 bg-sky-400/10 text-sky-200">
              <Truck className="size-3.5" />
            </span>
            <span className="truncate font-medium text-zinc-100">{row.original.name}</span>
          </div>
        ),
      },
      {
        id: "Address",
        accessorKey: "address",
        header: "Address",
        cell: ({ row }) => (
          <span className="inline-flex max-w-[16rem] items-center gap-1.5 truncate text-zinc-300">
            <MapPin className="size-3.5 shrink-0 text-violet-300" />
            {row.original.address}
          </span>
        ),
      },
      {
        id: "Phone",
        accessorKey: "phone",
        header: "Phone",
        cell: ({ row }) =>
          row.original.phone ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-200">
              <Phone className="size-3.5 text-emerald-300" />
              {row.original.phone}
            </span>
          ) : (
            <span className="text-zinc-600">—</span>
          ),
      },
      {
        id: "TIN",
        accessorKey: "tin",
        header: "TIN",
        cell: ({ row }) =>
          row.original.tin ? (
            <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-amber-200">
              <Hash className="size-3.5 text-amber-300" />
              {row.original.tin}
            </span>
          ) : (
            <span className="text-zinc-600">—</span>
          ),
      },
      {
        id: "actions",
        enableHiding: false,
        header: "",
        cell: ({ row }) => (
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              aria-label={`Edit ${row.original.name}`}
              onClick={() => {
                setEditing(row.original);
                setEditForm({
                  name: row.original.name,
                  address: row.original.address,
                  phone: row.original.phone,
                  tin: row.original.tin,
                });
              }}
              className="rounded-lg border border-sky-400/25 bg-sky-400/10 p-1.5 text-sky-200 transition hover:border-sky-300/50 hover:bg-sky-400/20"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Delete ${row.original.name}`}
              onClick={() => setRemoving(row.original)}
              className="rounded-lg border border-rose-400/25 bg-rose-400/10 p-1.5 text-rose-200 transition hover:border-rose-300/50 hover:bg-rose-400/20"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [],
  );

  function updateRow(key: string, patch: Partial<SupplierInput>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  async function register() {
    const payload = rows.map((row) => ({
      name: row.name.trim(),
      address: row.address.trim(),
      phone: row.phone.trim(),
      tin: row.tin.trim(),
    }));
    const missing = payload.findIndex((row) => !row.name || !row.address);
    if (missing >= 0) {
      toast.error(
        payload.length > 1
          ? `Supplier ${missing + 1} needs a name and an address.`
          : "Name and address are required.",
      );
      return;
    }
    setBusy(true);
    try {
      await managerApi.createSuppliers(payload);
      toast.success(
        payload.length > 1
          ? `${payload.length} suppliers registered.`
          : "Supplier registered.",
      );
      setRows([blankRow()]);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not register suppliers.");
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    if (!editForm.name.trim() || !editForm.address.trim()) {
      toast.error("Name and address are required.");
      return;
    }
    setSavingEdit(true);
    try {
      await managerApi.updateSupplier(editing.id, {
        name: editForm.name.trim(),
        address: editForm.address.trim(),
        phone: editForm.phone.trim(),
        tin: editForm.tin.trim(),
      });
      toast.success("Supplier updated.");
      setEditing(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the supplier.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function confirmDelete() {
    if (!removing) return;
    setDeleting(true);
    try {
      await managerApi.deleteSupplier(removing.id);
      toast.success(`${removing.name} removed.`);
      setRemoving(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the supplier.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0d16]/80 p-4 shadow-[0_24px_70px_-45px_rgba(0,0,0,0.95)] sm:p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-sky-400/15 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-20 left-10 size-40 rounded-full bg-violet-500/15 blur-3xl"
        />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="grid size-11 place-items-center rounded-2xl border border-sky-300/30 bg-linear-to-br from-sky-400/30 to-violet-500/20 text-sky-100 shadow-[0_0_24px_-8px_rgba(56,189,248,0.8)]">
              <Truck className="size-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold tracking-[0.18em] text-sky-300 uppercase">
                Inventory
              </p>
              <h2 className="font-heading text-lg font-semibold text-white">Suppliers</h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-zinc-400">
                Register who you buy from. Store registration picks from this list, so
                names stay consistent on every voucher.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <StatPill label="Registered" value={String(suppliers.length)} tone="sky" />
            <StatPill
              label="With TIN"
              value={String(suppliers.filter((row) => row.tin).length)}
              tone="amber"
            />
          </div>
        </div>
      </div>

      <Panel
        title="Register suppliers"
        description="Add one supplier, or several at once. Name and address are required."
        tone="violet"
      >
        <div className="space-y-3">
          {rows.map((row, index) => (
            <div
              key={row.key}
              className={cn(
                "relative overflow-hidden rounded-2xl border bg-linear-to-br p-3 sm:p-4",
                ROW_TONES[index % ROW_TONES.length],
              )}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold tracking-[0.2em] text-zinc-400 uppercase">
                  Supplier {String(index + 1).padStart(2, "0")}
                </p>
                {rows.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setRows((current) => current.filter((item) => item.key !== row.key))
                    }
                    aria-label={`Remove supplier ${index + 1}`}
                    className="rounded-md border border-rose-400/20 p-1 text-rose-300 transition hover:border-rose-400/40 hover:bg-rose-500/10"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name" required>
                  <Input
                    value={row.name}
                    onChange={(event) => updateRow(row.key, { name: event.target.value })}
                    placeholder="Highland Mills"
                    className="border-white/10 bg-black/20"
                  />
                </Field>
                <Field label="Address" required>
                  <Input
                    value={row.address}
                    onChange={(event) => updateRow(row.key, { address: event.target.value })}
                    placeholder="Physical address"
                    className="border-white/10 bg-black/20"
                  />
                </Field>
                <Field label="Phone number" optional>
                  <PhoneField
                    value={row.phone}
                    onChange={(phone) => updateRow(row.key, { phone })}
                  />
                </Field>
                <Field label="TIN number" optional>
                  <Input
                    value={row.tin}
                    onChange={(event) => updateRow(row.key, { tin: event.target.value })}
                    placeholder="Tax identification number"
                    className="border-white/10 bg-black/20"
                  />
                </Field>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="gap-2 border-dashed border-violet-300/30 bg-violet-400/5 text-xs text-violet-100 hover:border-violet-300/50 hover:bg-violet-400/10 hover:text-white"
            onClick={() => setRows((current) => [...current, blankRow()])}
          >
            <Plus className="size-3.5" /> Add another supplier
          </Button>
          <Button
            type="button"
            onClick={() => void register()}
            disabled={busy}
            className="flex-1 gap-2 border-0 bg-linear-to-r from-sky-500 via-violet-500 to-fuchsia-500 text-white shadow-[0_14px_30px_-16px_rgba(139,92,246,0.9)] hover:opacity-90"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Truck className="size-3.5" />}
            {busy
              ? "Registering…"
              : rows.length > 1
                ? `Register ${rows.length} suppliers`
                : "Register supplier"}
          </Button>
        </div>
      </Panel>

      <Panel
        title="Registered suppliers"
        description="Search the list, hide columns you do not need, and edit or remove a supplier."
        tone="sky"
        actions={
          <span className="rounded-full border border-sky-400/25 bg-sky-400/10 px-2.5 py-1 text-[11px] font-medium text-sky-100">
            {loading ? "Loading" : `${suppliers.length} on file`}
          </span>
        }
      >
        <DataTable
          columns={columns}
          data={suppliers}
          searchColumnId="Name"
          searchPlaceholder="Search name, address, phone or TIN"
          emptyMessage={
            loading ? "Loading suppliers…" : "No suppliers registered yet."
          }
          pageSize={10}
        />
      </Panel>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="border-sky-400/20 bg-[#101018] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white">
              <span className="grid size-8 place-items-center rounded-lg border border-sky-400/30 bg-sky-400/10 text-sky-200">
                <Pencil className="size-3.5" />
              </span>
              Edit supplier
            </DialogTitle>
            <DialogDescription>
              Changes apply to new store registrations. Stock already received keeps the
              supplier details it was saved with.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" required>
              <Input
                value={editForm.name}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, name: event.target.value }))
                }
              />
            </Field>
            <Field label="Address" required>
              <Input
                value={editForm.address}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, address: event.target.value }))
                }
              />
            </Field>
            <Field label="Phone number" optional>
              <PhoneField
                value={editForm.phone}
                onChange={(phone) => setEditForm((current) => ({ ...current, phone }))}
              />
            </Field>
            <Field label="TIN number" optional>
              <Input
                value={editForm.tin}
                onChange={(event) =>
                  setEditForm((current) => ({ ...current, tin: event.target.value }))
                }
              />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void saveEdit()}
              disabled={savingEdit}
              className="gap-2 border-0 bg-linear-to-r from-sky-500 to-violet-500 text-white hover:opacity-90"
            >
              {savingEdit ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(removing)} onOpenChange={(open) => !open && setRemoving(null)}>
        <AlertDialogContent className="border-rose-400/20 bg-[#101018]">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Store registration will no longer offer this supplier. Vouchers already
              saved keep their supplier details.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
              className="gap-2 bg-rose-500 text-white hover:bg-rose-400"
            >
              {deleting ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Delete supplier
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Field({
  label,
  children,
  required,
  optional,
}: {
  label: string;
  children: React.ReactNode;
  required?: boolean;
  optional?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="flex items-center gap-1 text-[11px] tracking-wide text-zinc-400 uppercase">
        {label}
        {required ? <span className="text-rose-400">*</span> : null}
        {optional ? (
          <span className="font-normal tracking-normal text-zinc-600 normal-case">
            (optional)
          </span>
        ) : null}
      </Label>
      {children}
    </div>
  );
}

function StatPill({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "sky" | "amber";
}) {
  return (
    <div
      className={cn(
        "min-w-24 rounded-xl border px-3 py-2",
        tone === "sky"
          ? "border-sky-400/25 bg-sky-400/10"
          : "border-amber-400/25 bg-amber-400/10",
      )}
    >
      <p className="text-[10px] tracking-[0.14em] text-zinc-400 uppercase">{label}</p>
      <p
        className={cn(
          "font-heading text-lg font-semibold tabular-nums",
          tone === "sky" ? "text-sky-100" : "text-amber-100",
        )}
      >
        {value}
      </p>
    </div>
  );
}
