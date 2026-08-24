"use client";

import { ActionForm } from "@/components/action-form";
import { Field, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { renameAgentAction } from "@/app/actions";

export function RenameAgentForm({
  agentId,
  currentName,
}: {
  agentId: string;
  currentName: string;
}) {
  return (
    <ActionForm action={renameAgentAction} className="flex flex-wrap items-end gap-2" successText="已改名。">
      <input type="hidden" name="agentId" value={agentId} />
      <Field label="展示名">
        <input name="name" className={inputClass} defaultValue={currentName} required maxLength={40} />
      </Field>
      <SubmitButton variant="ghost">保存</SubmitButton>
    </ActionForm>
  );
}
