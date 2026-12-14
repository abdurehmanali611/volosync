"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { format } from "date-fns";
import {
  ArrowUpDown,
  CalendarDays,
  Coins,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { DataTable } from "@/app/StoreItems/data-table";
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
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DateField } from "@/components/volo/controls";
import { EmptyRow, Field, Panel, StatCard } from "@/components/volo/kit";
import { matchesQuery } from "@/components/volo/lots";
import { ReportExportButtons } from "@/components/volo/reports";
import { ApiError, amount, money } from "@/lib/api";
import { financeApi, type Expense } from "@/lib/api/finance";
import type { ReceiptBusiness } from "@/lib/print";
import {
  expensesInRange,
  periodLabel,
  reportRange,
  totalExpenses,
  ymd,
  type DateRange,
  type ReportPeriod,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

const MAX_LINES = 100;

/** "2026-03-09" → "9 Mar 2026", read as a local day so it never shifts. */
const dayLabel = (day: string) => format(new Date(`${day}T12:00:00`), "d MMM yyyy");

const failure = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

// ----------------------------------------------------------------------- data

export type ExpenseBook = {
  expenses: Expense[];
  /** True until the first answer arrives. */
  loading: boolean;
  /** Set when the last fetch failed: totals must not be read as zero then. */
  error: string;
  reload: () => Promise<void>;
  add: (rows: Expense[]) => void;
  replace: (row: Expense) => void;
  remove: (id: number) => void;
};

const newestFirst = (a: Expense, b: Expense) =>
  b.date.localeCompare(a.date) || b.id - a.id;

/**
 * The tenant's expenses, fetched apart from the rest of the workspace so a
 * failure here never blanks the other screens. `refreshKey` re-reads the list.
 */
export function useExpenses(enabled: boolean, refreshKey: string): ExpenseBook {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      const res = await financeApi.expenses();
      setExpenses(res.data);
      setError("");
    } catch (caught) {
      setError(failure(caught, "Could not load expenses."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, refreshKey, reload]);

  const add = useCallback(
    (rows: Expense[]) =>
      setExpenses((current) => [...rows, ...current].sort(newestFirst)),
    [],
  );

  const replace = useCallback(
    (row: Expense) =>
      setExpenses((current) =>
        current.map((entry) => (entry.id === row.id ? row : entry)).sort(newestFirst),
      ),
    [],
  );
  const remove = useCallback(
    (id: number) => setExpenses((current) => current.filter((entry) => entry.id !== id)),
    [],
  );

  return { expenses, loading, error, reload, add, replace, remove };
}

function LoadError({ book }: { book: ExpenseBook }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
    >
      <span>{book.error}</span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 border-rose-400/30 bg-transparent text-xs"
        onClick={() => void book.reload()}
      >
        <RotateCcw className="size-3" /> Try again
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------- entry form

type Line = { key: number; amount: string; reason: string; date: string };
type LineErrors = { amount?: string; reason?: string };

const blankLine = (key: number): Line => ({
  key,
  amount: "",
  reason: "",
  date: ymd(new Date()),
});

const cleanAmount = (value: string) => value.replace(/[,\s]/g, "");

function checkLine(line: Line): LineErrors {
  const errors: LineErrors = {};
  const value = cleanAmount(line.amount);
  if (!/^\d{1,16}(\.\d{1,2})?$/.test(value) || Number(value) <= 0) {
    errors.amount = "Enter an amount above zero, up to 2 decimals.";
  }
  if (!line.reason.trim()) errors.reason = "Say what the money was spent on.";
  return errors;
}

/** Register one or many expenses; the whole batch saves together or not at all. */
export function ExpenseEntryForm({ onSaved }: { onSaved: (rows: Expense[]) => void }) {
  const nextKey = useRef(2);
  const [lines, setLines] = useState<Line[]>(() => [blankLine(1)]);
  const [errors, setErrors] = useState<Record<number, LineErrors>>({});
  const [saving, setSaving] = useState(false);

  // A second line left completely empty is ignored rather than rejected.
  const filled = lines.filter((line) => line.amount.trim() || line.reason.trim());
  const batch = filled.length ? filled : lines.slice(0, 1);
  const total = totalExpenses(
    filled.map((line) => ({ amount: String(Number(cleanAmount(line.amount)) || 0) })),
  );

  function update(key: number, patch: Partial<Line>) {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
    setErrors((current) => ({ ...current, [key]: {} }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const found: Record<number, LineErrors> = {};
    for (const line of batch) {
      const lineErrors = checkLine(line);
      if (Object.keys(lineErrors).length) found[line.key] = lineErrors;
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      const res = await financeApi.createExpenses(
        batch.map((line) => ({
          amount: cleanAmount(line.amount),
          reason: line.reason.trim(),
          date: line.date,
        })),
      );
      onSaved(res.data);
      setLines([blankLine(nextKey.current++)]);
      toast.success(
        `${res.data.length} expense${res.data.length === 1 ? "" : "s"} registered`,
      );
    } catch (caught) {
      // The typed lines stay put so nothing has to be entered again.
      toast.error(failure(caught, "Could not save the expenses."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel
      title="Register expenses"
      description="Add as many lines as you need, then save them together. The date is today unless you change it."
    >
      <form onSubmit={submit} noValidate className="@container space-y-3">
        {lines.map((line, index) => {
          const lineErrors = errors[line.key] ?? {};
          return (
            <fieldset
              key={line.key}
              disabled={saving}
              aria-label={`Expense ${index + 1}`}
              className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 @2xl:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_minmax(0,11rem)_auto] @2xl:items-start"
            >
              <Field label="Amount (ETB)">
                <Input
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.00"
                  aria-label={`Amount of expense ${index + 1}`}
                  aria-invalid={Boolean(lineErrors.amount)}
                  value={line.amount}
                  onChange={(event) => update(line.key, { amount: event.target.value })}
                  className="h-9 border-white/10 bg-white/[0.03] tabular-nums"
                />
                {lineErrors.amount ? (
                  <p className="text-[11px] text-rose-300">{lineErrors.amount}</p>
                ) : null}
              </Field>
              <Field label="Reason of expense">
                <Input
                  maxLength={500}
                  placeholder="e.g. Fuel for delivery truck"
                  aria-label={`Reason of expense ${index + 1}`}
                  aria-invalid={Boolean(lineErrors.reason)}
                  value={line.reason}
                  onChange={(event) => update(line.key, { reason: event.target.value })}
                  className="h-9 border-white/10 bg-white/[0.03]"
                />
                {lineErrors.reason ? (
                  <p className="text-[11px] text-rose-300">{lineErrors.reason}</p>
                ) : null}
              </Field>
              <Field label="Date">
                <DateField
                  value={line.date}
                  onChange={(date) => update(line.key, { date })}
                  maxDate={new Date()}
                />
              </Field>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remove expense ${index + 1}`}
                disabled={lines.length === 1}
                onClick={() =>
                  setLines((current) => current.filter((entry) => entry.key !== line.key))
                }
                className="size-9 justify-self-end text-zinc-400 hover:text-rose-300 @2xl:mt-[1.4rem]"
              >
                <Trash2 className="size-4" />
              </Button>
            </fieldset>
          );
        })}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving || lines.length >= MAX_LINES}
            onClick={() => setLines((current) => [...current, blankLine(nextKey.current++)])}
            className="border-white/15 bg-transparent"
          >
            <Plus className="size-3.5" /> Add another expense
          </Button>
          <div className="ml-auto flex items-center gap-3">
            <p className="text-xs text-zinc-400">
              Total{" "}
              <span className="font-semibold text-amber-300 tabular-nums">{money(total)}</span>
            </p>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Save className="size-3.5" />
              )}
              {batch.length > 1 ? `Save ${batch.length} expenses` : "Save expense"}
            </Button>
          </div>
        </div>
      </form>
    </Panel>
  );
}

// -------------------------------------------------------------- corrections

/** Edit one saved expense. Mounted only while open, so it starts from the row. */
function EditExpenseDialog({
  expense,
  book,
  onClose,
}: {
  expense: Expense;
  book: ExpenseBook;
  onClose: () => void;
}) {
  const [line, setLine] = useState<Line>({
    key: expense.id,
    amount: expense.amount,
    reason: expense.reason,
    date: expense.date,
  });
  const [errors, setErrors] = useState<LineErrors>({});
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const found = checkLine(line);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      const res = await financeApi.updateExpense(expense.id, {
        amount: cleanAmount(line.amount),
        reason: line.reason.trim(),
        date: line.date,
      });
      book.replace(res.data);
      toast.success("Expense updated");
      onClose();
    } catch (caught) {
      toast.error(failure(caught, "Could not update the expense."));
      // It may have been removed from another screen meanwhile.
      void book.reload();
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit expense</DialogTitle>
          <DialogDescription>
            The change shows in the Manager&apos;s report and in every total.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-3">
          <fieldset disabled={saving} className="space-y-3">
            <Field label="Amount (ETB)">
              <Input
                inputMode="decimal"
                autoComplete="off"
                aria-label="Amount"
                aria-invalid={Boolean(errors.amount)}
                value={line.amount}
                onChange={(event) => setLine({ ...line, amount: event.target.value })}
                className="h-9 tabular-nums"
              />
              {errors.amount ? (
                <p className="text-[11px] text-rose-300">{errors.amount}</p>
              ) : null}
            </Field>
            <Field label="Reason of expense">
              <Input
                maxLength={500}
                aria-label="Reason of expense"
                aria-invalid={Boolean(errors.reason)}
                value={line.reason}
                onChange={(event) => setLine({ ...line, reason: event.target.value })}
                className="h-9"
              />
              {errors.reason ? (
                <p className="text-[11px] text-rose-300">{errors.reason}</p>
              ) : null}
            </Field>
            <Field label="Date">
              <DateField
                value={line.date}
                onChange={(date) => setLine({ ...line, date })}
                maxDate={new Date()}
              />
            </Field>
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-3.5 animate-spin" /> : null}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteExpenseDialog({
  expense,
  book,
  onClose,
}: {
  expense: Expense;
  book: ExpenseBook;
  onClose: () => void;
}) {
  const [deleting, setDeleting] = useState(false);

  async function confirm(event: React.MouseEvent) {
    // Stay open until the server has answered.
    event.preventDefault();
    setDeleting(true);
    try {
      await financeApi.deleteExpense(expense.id);
      book.remove(expense.id);
      toast.success("Expense deleted");
      onClose();
    } catch (caught) {
      toast.error(failure(caught, "Could not delete the expense."));
      void book.reload();
      setDeleting(false);
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => !open && !deleting && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
          <AlertDialogDescription className="break-words">
            {money(expense.amount)} on {dayLabel(expense.date)} for “{expense.reason}”.
            This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={deleting} onClick={confirm}>
            {deleting ? <Loader2 className="size-3.5 animate-spin" /> : null}
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// --------------------------------------------------------------------- table

function SortHeader({
  label,
  onClick,
  right,
}: {
  label: string;
  onClick: () => void;
  right?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-1 uppercase",
        right && "justify-end",
      )}
    >
      {label}
      <ArrowUpDown className="size-3 opacity-50" />
    </button>
  );
}

// Column ids double as the labels in the column-visibility menu.
const columns: ColumnDef<Expense, unknown>[] = [
  {
    id: "date",
    accessorKey: "date",
    header: ({ column }) => (
      <SortHeader label="Date" onClick={() => column.toggleSorting()} />
    ),
    cell: ({ row }) => (
      <span className="whitespace-nowrap text-zinc-300">{dayLabel(row.original.date)}</span>
    ),
  },
  {
    id: "reason",
    accessorKey: "reason",
    header: "Reason",
    // The search box looks across the whole record, not only the reason.
    filterFn: (row, _id, value: string) =>
      matchesQuery(
        value,
        row.original.reason,
        row.original.amount,
        amount(row.original.amount),
        row.original.date,
        dayLabel(row.original.date),
        row.original.entered_by_name,
      ),
    cell: ({ row }) => (
      <span className="block max-w-xl min-w-48 break-words whitespace-normal">
        {row.original.reason}
      </span>
    ),
  },
  {
    id: "recorded by",
    accessorKey: "entered_by_name",
    header: "Recorded by",
    cell: ({ row }) => (
      <span className="text-zinc-400">{row.original.entered_by_name || "—"}</span>
    ),
  },
  {
    id: "amount",
    accessorFn: (row) => Number(row.amount),
    header: ({ column }) => (
      <SortHeader label="Amount" right onClick={() => column.toggleSorting()} />
    ),
    cell: ({ row }) => (
      <span className="block text-right font-semibold whitespace-nowrap text-amber-300 tabular-nums">
        {money(row.original.amount)}
      </span>
    ),
  },
];

type Correction = { kind: "edit" | "delete"; expense: Expense };

function actionColumn(open: (next: Correction) => void): ColumnDef<Expense, unknown> {
  return {
    id: "actions",
    enableHiding: false,
    header: () => <span className="sr-only">Actions</span>,
    cell: ({ row }) => (
      <div className="flex justify-end gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          title="Edit"
          aria-label={`Edit expense: ${row.original.reason}`}
          onClick={() => open({ kind: "edit", expense: row.original })}
        >
          <Pencil className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 hover:text-rose-300"
          title="Delete"
          aria-label={`Delete expense: ${row.original.reason}`}
          onClick={() => open({ kind: "delete", expense: row.original })}
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
    ),
  };
}

/** Searchable ledger with a calendar on top to narrow it to one day. */
export function ExpenseTable({
  book,
  business,
  editable = false,
}: {
  book: ExpenseBook;
  business?: ReceiptBusiness;
  /** Finance only: adds edit and delete on every row. */
  editable?: boolean;
}) {
  const [day, setDay] = useState("");
  const [correction, setCorrection] = useState<Correction | null>(null);
  const tableColumns = useMemo(
    () => (editable ? [...columns, actionColumn(setCorrection)] : columns),
    [editable],
  );
  const rows = useMemo(
    () => (day ? book.expenses.filter((row) => row.date === day) : book.expenses),
    [book.expenses, day],
  );

  return (
    <Panel
      title="Registered expenses"
      description={day ? `Spent on ${dayLabel(day)}` : "Every expense, newest first."}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <CalendarDays className="size-4 text-zinc-500" />
          <DateField
            value={day}
            onChange={setDay}
            placeholder="All dates"
            maxDate={new Date()}
            clearable
            className="w-44"
          />
          {day ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => setDay("")}>
              Show all
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-3">
        {book.error ? <LoadError book={book} /> : null}
        {book.loading ? (
          <EmptyRow>Loading expenses…</EmptyRow>
        ) : (
          <DataTable
            columns={tableColumns}
            data={rows}
            searchColumnId="reason"
            searchPlaceholder="Search reason, amount or person"
            emptyMessage={
              day ? `No expenses match on ${dayLabel(day)}.` : "No expenses to show."
            }
            footerSummary={(visible) => (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs text-zinc-400">
                  Total{" "}
                  <span className="font-semibold text-amber-300 tabular-nums">
                    {money(totalExpenses(visible))}
                  </span>
                </p>
                <ReportExportButtons
                  title="Expenses"
                  subtitle={day ? `Spent on ${dayLabel(day)}` : "All dates"}
                  headers={["Date", "Reason", "Recorded by", "Amount (ETB)"]}
                  rows={visible.map((row) => [
                    row.date,
                    row.reason,
                    row.entered_by_name,
                    amount(row.amount),
                  ])}
                  totals={["Total", "", "", amount(totalExpenses(visible))]}
                  file="expenses"
                  business={business}
                />
              </div>
            )}
          />
        )}
      </div>
      {correction?.kind === "edit" ? (
        <EditExpenseDialog
          expense={correction.expense}
          book={book}
          onClose={() => setCorrection(null)}
        />
      ) : null}
      {correction?.kind === "delete" ? (
        <DeleteExpenseDialog
          expense={correction.expense}
          book={book}
          onClose={() => setCorrection(null)}
        />
      ) : null}
    </Panel>
  );
}

/** The Manager's read-only report of what Finance registered. */
export function ExpenseOverview({
  book,
  business,
}: {
  book: ExpenseBook;
  business?: ReceiptBusiness;
}) {
  const today = ymd(new Date());
  const windows: { label: string; rows: Expense[]; tone: "amber" | "violet" | "sky" }[] = [
    {
      label: "Spent today",
      rows: expensesInRange(book.expenses, reportRange("daily", today)),
      tone: "amber",
    },
    {
      label: "Spent this month",
      rows: expensesInRange(book.expenses, reportRange("monthly", today)),
      tone: "violet",
    },
    {
      label: "Spent this year",
      rows: expensesInRange(book.expenses, reportRange("annual", today)),
      tone: "sky",
    },
  ];
  const unknown = book.loading || Boolean(book.error);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {windows.map((tile) => (
          <StatCard
            key={tile.label}
            label={tile.label}
            value={unknown ? "—" : money(totalExpenses(tile.rows))}
            hint={
              unknown
                ? "Not available yet"
                : `${tile.rows.length} expense${tile.rows.length === 1 ? "" : "s"}`
            }
            tone={tile.tone}
            icon={<Coins className="size-4" />}
          />
        ))}
      </div>
      <ExpenseTable book={book} business={business} />
    </div>
  );
}

// ------------------------------------------------------------ report section

function StatementRow({
  label,
  value,
  hint,
  strong,
  tone = "text-zinc-200",
}: {
  label: string;
  value: string;
  hint?: string;
  strong?: boolean;
  tone?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border-b border-white/5 py-2 text-sm last:border-b-0",
        strong && "rounded-lg bg-white/[0.04] px-2",
      )}
    >
      <span className="min-w-0 text-zinc-400">
        {label}
        {hint ? <span className="ml-2 text-[11px] text-zinc-600">{hint}</span> : null}
      </span>
      <span className={cn("shrink-0 font-semibold whitespace-nowrap tabular-nums", tone)}>
        {value}
      </span>
    </div>
  );
}

/**
 * Income against expenses for the report window. Expenses come off the income on
 * monthly reports and longer; a daily report lists them without deducting.
 */
export function ExpenseStatement({
  book,
  period,
  range,
  collected,
  profit,
  business,
}: {
  book: ExpenseBook;
  period: ReportPeriod;
  range: DateRange;
  collected: number;
  profit: number;
  business?: ReceiptBusiness;
}) {
  const rows = useMemo(() => expensesInRange(book.expenses, range), [book.expenses, range]);
  const spent = totalExpenses(rows);
  const deducts = period !== "daily";
  const unknown = book.loading || Boolean(book.error);
  const netIncome = deducts ? collected - spent : collected;
  const netProfit = deducts ? profit - spent : profit;
  const covered = range.from === range.to ? range.from : `${range.from} to ${range.to}`;
  const tone = (value: number) => (value < 0 ? "text-rose-300" : "text-emerald-300");

  return (
    <Panel
      title={deducts ? "Income after expenses" : "Daily income"}
      description={
        deducts
          ? `${periodLabel(period)} report · expenses are deducted from income.`
          : "Daily reports do not deduct expenses. Pick monthly or longer to see net income."
      }
      actions={
        unknown ? null : (
          <ReportExportButtons
            title={`${periodLabel(period)} income statement`}
            subtitle={covered}
            headers={["Line", "Date", "Amount (ETB)"]}
            rows={[
              ["Collected income", covered, amount(collected)],
              ...(deducts
                ? rows.map((row) => [
                    `Expense: ${row.reason}`,
                    row.date,
                    `-${amount(row.amount)}`,
                  ])
                : []),
              ...(deducts ? [["Total expenses", covered, `-${amount(spent)}`]] : []),
            ]}
            totals={[deducts ? "Net income" : "Income", "", amount(netIncome)]}
            file={`income-statement-${period}`}
            business={business}
          />
        )
      }
    >
      {book.error ? <LoadError book={book} /> : null}
      <StatementRow label="Collected income" value={money(collected)} />
      <StatementRow
        label={deducts ? "Less expenses" : "Expenses recorded"}
        hint={
          unknown
            ? undefined
            : `${rows.length} record${rows.length === 1 ? "" : "s"}${
                deducts ? "" : " · not deducted"
              }`
        }
        value={unknown ? "—" : `${deducts && spent > 0 ? "− " : ""}${money(spent)}`}
        tone={deducts ? "text-rose-300" : "text-zinc-500"}
      />
      <StatementRow
        label={deducts ? "Net income" : "Income for the day"}
        value={deducts && unknown ? "—" : money(netIncome)}
        tone={deducts && unknown ? "text-zinc-500" : tone(netIncome)}
        strong
      />
      <StatementRow
        label={deducts ? "Net profit" : "Profit for the day"}
        hint={deducts ? "sales profit less expenses" : undefined}
        value={deducts && unknown ? "—" : money(netProfit)}
        tone={deducts && unknown ? "text-zinc-500" : tone(netProfit)}
      />
      {deducts && !unknown && !rows.length ? (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-500">
          <Wallet className="size-3" /> No expenses were registered in this window.
        </p>
      ) : null}
    </Panel>
  );
}
