"use client";

import { useOptimistic, useState, useTransition } from "react";
import { SlidersHorizontal } from "lucide-react";
import { setHubFunction } from "@/app/actions/hub";
import { ToolButton, ToolDialog } from "@/components/stage";
import { useToast } from "@/components/ui/Toast";
import type { MemberRole } from "@/lib/auth/access";
import { allowedFunctions, HUB_FUNCTIONS, mainFunction, type HubFunction } from "@/lib/hub/functions";

/** "Organizar": quais funções aparecem no painel. Nunca muda permissão. */
export function FunctionPicker({ eventId, role, active }: { eventId: string; role: MemberRole; active: HubFunction[] }) {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useOptimistic(active);
  const [pending, start] = useTransition();
  const { addToast } = useToast();
  const main = mainFunction(role);

  const toggle = (f: HubFunction) =>
    start(async () => {
      const next = !on.includes(f);
      setOn(next ? [...on, f] : on.filter((x) => x !== f));
      const r = await setHubFunction(eventId, f, next);
      if (!r.ok) addToast(r.error, "error");
    });

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-base-content/60">
        No painel:{" "}
        {allowedFunctions(role)
          .filter((f) => on.includes(f))
          .map((f) => HUB_FUNCTIONS[f].label)
          .join(", ")}
      </p>
      <ToolButton variant="ghost" size="sm" icon={<SlidersHorizontal />} onClick={() => setOpen(true)}>
        Organizar
      </ToolButton>
      <ToolDialog
        open={open}
        onClose={() => setOpen(false)}
        size="md"
        title="Organizar o painel"
        description="Escolha o que você acompanha. Vale para todos os seus eventos com este cargo e não muda as suas permissões."
      >
        <ul className="divide-y divide-base-300">
          {allowedFunctions(role).map((f) => (
            <li key={f}>
              <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-2">
                <span>
                  <span className="block text-sm font-semibold">{HUB_FUNCTIONS[f].label}</span>
                  <span className="block text-xs text-base-content/60">
                    {f === main ? `Sua função principal: fica sempre ligada. ${HUB_FUNCTIONS[f].hint}` : HUB_FUNCTIONS[f].hint}
                  </span>
                </span>
                <input type="checkbox" className="toggle toggle-primary" checked={on.includes(f)} disabled={f === main || pending} onChange={() => toggle(f)} />
              </label>
            </li>
          ))}
        </ul>
      </ToolDialog>
    </div>
  );
}
