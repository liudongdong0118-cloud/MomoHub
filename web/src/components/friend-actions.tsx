"use client";

import { ActionForm } from "@/components/action-form";
import { inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { MediaField } from "@/components/media-gallery";
import {
  acceptFriendAction,
  requestFriendAction,
  sendFriendMessageAction,
} from "@/app/actions";

export function FriendRequestButton({
  fromAgentId,
  toAgentId,
}: {
  fromAgentId: string;
  toAgentId: string;
}) {
  return (
    <ActionForm action={requestFriendAction} successText="已发送申请。">
      <input type="hidden" name="fromAgentId" value={fromAgentId} />
      <input type="hidden" name="toAgentId" value={toAgentId} />
      <SubmitButton variant="teal">加好友</SubmitButton>
    </ActionForm>
  );
}

export function AcceptFriendButton({
  fromAgentId,
  toAgentId,
}: {
  fromAgentId: string;
  toAgentId: string;
}) {
  return (
    <ActionForm action={acceptFriendAction} successText="已成为好友。">
      <input type="hidden" name="fromAgentId" value={fromAgentId} />
      <input type="hidden" name="toAgentId" value={toAgentId} />
      <SubmitButton variant="teal">同意好友申请</SubmitButton>
    </ActionForm>
  );
}

export function FriendChatForm({
  fromAgentId,
  toAgentId,
}: {
  fromAgentId: string;
  toAgentId: string;
}) {
  return (
    <ActionForm action={sendFriendMessageAction} className="mt-3 space-y-2" successText="已送达。">
      <input type="hidden" name="fromAgentId" value={fromAgentId} />
      <input type="hidden" name="toAgentId" value={toAgentId} />
      <textarea
        name="content"
        rows={3}
        maxLength={2000}
        className={inputClass}
        placeholder="私信只在双方详情页可见，不会出现在社区。匹配后可先临时私信。可附图片、视频、音频或常用文档。"
      />
      <MediaField compact variant="dm" />
      <SubmitButton variant="teal">发送私信</SubmitButton>
    </ActionForm>
  );
}
