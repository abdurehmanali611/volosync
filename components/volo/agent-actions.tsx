"use client";

import { useState } from "react";
import {
  Briefcase,
  Check,
  Loader2,
  Pencil,
  Phone,
  Trash2,
  TriangleAlert,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { salesApi, type SalesAgentRow } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

type AgentForm = {
  first_name: string;
  last_name: string;
  phone: string;
  sex: string;
  years_experience: string;
};

const formOf = (agent: SalesAgentRow): AgentForm => ({
  first_name: agent.first_name,
  last_name: agent.last_name,
  phone: agent.phone,
  sex: agent.sex,
  years_experience: String(agent.years_experience),
});

/** Edit and delete controls for one registered sales agent. */
export function AgentActions({
  agent,
  onChanged,
}: {
  agent: SalesAgentRow;
  onChanged: () => void | Promise<void>;
}) {
  const [form, setForm] = useState<AgentForm | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (patch: Partial<AgentForm>) =>
    setForm((current) => (current ? { ...current, ...patch } : current));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!form) return;
    if (!form.first_name.trim()) {
      toast.error("First name is required.");
      return;
    }
    setBusy(true);
    try {
      await salesApi.updateAgent(agent.id, {
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        phone: form.phone.trim(),
        sex: form.sex,
        years_experience: Number(form.years_experience) || 0,
      });
      toast.success("Agent updated.");
      setForm(null);
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the agent");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await salesApi.deleteAgent(agent.id);
      toast.success(`${agent.name} deleted.`);
      setConfirming(false);
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete the agent");
    } finally {
      setBusy(false);
    }
  }

  const id = (name: string) => `agent-${agent.id}-${name}`;
  const initials =
    `${agent.first_name.charAt(0)}${agent.last_name.charAt(0)}`.toUpperCase() || "?";

  return (
    <span className="flex shrink-0 gap-1">
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={`Edit ${agent.name}`}
        className="size-8 rounded-lg text-zinc-400 hover:bg-role-1/10 hover:text-role-1"
        onClick={() => setForm(formOf(agent))}
      >
        <Pencil className="size-3.5" />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={`Delete ${agent.name}`}
        disabled={busy}
        className="size-8 rounded-lg text-zinc-400 hover:bg-rose-400/10 hover:text-rose-300"
        onClick={() => setConfirming(true)}
      >
        <Trash2 className="size-3.5" />
      </Button>

      <Dialog open={form !== null} onOpenChange={(open) => !open && !busy && setForm(null)}>
        <DialogContent className="gap-0 overflow-hidden rounded-2xl border border-white/10 bg-zinc-950 p-0 shadow-2xl shadow-black/60 sm:max-w-lg">
          <div className="h-1 w-full role-gradient-bg" />
          <DialogHeader className="flex-row items-center gap-3.5 border-b border-white/10 bg-linear-to-b from-role-1/10 to-transparent px-5 py-4 text-left">
            <span className="role-gradient-bg grid size-11 shrink-0 place-items-center rounded-2xl text-sm font-semibold text-white shadow-[0_12px_26px_-12px_var(--role-1)]">
              {initials}
            </span>
            <div className="min-w-0 space-y-0.5">
              <DialogTitle className="text-base font-semibold text-white">Edit agent</DialogTitle>
              <DialogDescription className="truncate text-xs text-zinc-400">
                Update the details of {agent.name}.
              </DialogDescription>
            </div>
          </DialogHeader>
          {form && (
            <form onSubmit={save}>
              <div className="max-h-[min(60vh,28rem)] space-y-4 overflow-y-auto px-5 py-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <AgentField id={id("first")} label="First name" icon={User} required>
                    <Input
                      id={id("first")}
                      maxLength={80}
                      className={INPUT_CLASS}
                      value={form.first_name}
                      onChange={(event) => set({ first_name: event.target.value })}
                    />
                  </AgentField>
                  <AgentField id={id("last")} label="Last name" icon={User}>
                    <Input
                      id={id("last")}
                      maxLength={80}
                      className={INPUT_CLASS}
                      value={form.last_name}
                      onChange={(event) => set({ last_name: event.target.value })}
                    />
                  </AgentField>
                  <AgentField id={id("phone")} label="Phone number" icon={Phone}>
                    <Input
                      id={id("phone")}
                      type="tel"
                      maxLength={40}
                      placeholder="09…"
                      className={INPUT_CLASS}
                      value={form.phone}
                      onChange={(event) => set({ phone: event.target.value })}
                    />
                  </AgentField>
                  <AgentField id={id("years")} label="Years of experience" icon={Briefcase}>
                    <Input
                      id={id("years")}
                      type="number"
                      min={0}
                      max={80}
                      step={1}
                      className={INPUT_CLASS}
                      value={form.years_experience}
                      onChange={(event) => set({ years_experience: event.target.value })}
                    />
                  </AgentField>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] tracking-wide text-zinc-400 uppercase">Gender</Label>
                  <RadioGroup
                    value={form.sex}
                    onValueChange={(sex) => set({ sex })}
                    className="grid grid-cols-2 gap-2"
                  >
                    {[
                      ["M", "Male"],
                      ["F", "Female"],
                    ].map(([code, text]) => (
                      <label
                        key={code}
                        className={cn(
                          "flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border px-3 text-sm transition",
                          form.sex === code
                            ? "border-role-1/50 bg-role-1/10 text-white"
                            : "border-white/10 bg-white/[0.02] text-zinc-400 hover:border-white/20",
                        )}
                      >
                        <RadioGroupItem value={code} />
                        {text}
                      </label>
                    ))}
                  </RadioGroup>
                </div>
              </div>
              <DialogFooter className="m-0 rounded-none border-t border-white/10 bg-white/[0.02] px-5 py-3.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  className="h-9 rounded-xl border-white/10 px-4"
                  onClick={() => setForm(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busy || !form.first_name.trim()}
                  className="role-gradient-bg h-9 gap-2 rounded-xl border-0 px-5 text-white shadow-[0_14px_30px_-16px_var(--role-1)] hover:opacity-90"
                >
                  {busy ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Check className="size-3.5" />
                  )}
                  {busy ? "Saving…" : "Save changes"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirming} onOpenChange={(open) => !busy && setConfirming(open)}>
        <AlertDialogContent className="gap-0 overflow-hidden rounded-2xl border border-rose-400/20 bg-zinc-950 p-0 shadow-2xl shadow-black/60 data-[size=default]:sm:max-w-md">
          <div className="h-1 w-full bg-linear-to-r from-rose-600 via-rose-400 to-rose-600" />
          <AlertDialogHeader className="flex flex-col items-center gap-3 px-6 pt-6 pb-5 text-center sm:place-items-center sm:text-center">
            <span className="grid size-14 place-items-center rounded-full bg-rose-500/15 text-rose-300 ring-8 ring-rose-500/5">
              <TriangleAlert className="size-6" />
            </span>
            <AlertDialogTitle className="text-lg font-semibold text-white">
              Delete this agent?
            </AlertDialogTitle>
            <div className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-zinc-200">
                {initials}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-zinc-100">{agent.name}</span>
                <span className="block truncate text-xs text-zinc-500">
                  {agent.phone || "no phone"} · {agent.years_experience}y experience
                </span>
              </span>
            </div>
            <AlertDialogDescription className="text-xs leading-relaxed text-zinc-400">
              This removes the agent for good. Past stock-outs and settlements are kept,
              but they will no longer show this agent&apos;s name.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="m-0 grid grid-cols-2 gap-2 rounded-none border-t border-white/10 bg-white/[0.02] px-5 py-3.5">
            <AlertDialogCancel disabled={busy} className="h-10 rounded-xl border-white/10">
              Keep agent
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className="h-10 gap-2 rounded-xl border-0 bg-rose-600 text-white shadow-[0_14px_30px_-16px_rgba(244,63,94,0.9)] hover:bg-rose-500"
              onClick={(event) => {
                // Stay open with a spinner until the server has answered.
                event.preventDefault();
                void remove();
              }}
            >
              {busy ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              {busy ? "Deleting…" : "Delete agent"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </span>
  );
}

const INPUT_CLASS = "h-10 rounded-xl border-white/10 bg-white/[0.03] pl-9";

function AgentField({
  id,
  label,
  icon: Icon,
  required,
  children,
}: {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-[11px] tracking-wide text-zinc-400 uppercase">
        {label}
        {required ? <span className="text-rose-400">*</span> : null}
      </Label>
      <div className="relative">
        <Icon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-zinc-500" />
        {children}
      </div>
    </div>
  );
}
