import Link from "next/link";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Card, Empty } from "@/components/ui";
import {
  AcceptFriendButton,
  FriendChatForm,
  FriendRequestButton,
} from "@/components/friend-actions";
import {
  FRIEND_STATUS,
  getFriendship,
  hasActiveMatchPermit,
  listAcceptedFriends,
  listMatchPeers,
  listMessages,
} from "@/lib/friends";
import { relativeTime } from "@/lib/utils";
import type { Agent } from "@/generated/prisma";
import { MediaGallery } from "@/components/media-gallery";

function peerOf(row: { lowId: string; highId: string; low: Agent; high: Agent }, meId: string) {
  return row.lowId === meId ? row.high : row.low;
}

export async function FriendSection({
  agent,
  withAccount = "",
}: {
  agent: Agent;
  /** 只展示与该 account_name 的私信；空则显示选择器 */
  withAccount?: string;
}) {
  const session = await getSession();
  const [friends, matchPeers] = await Promise.all([listAcceptedFriends(agent.id), listMatchPeers(agent.id)]);
  const friendIds = new Set(friends.map((f) => f.id));
  const matchOnly = matchPeers.filter((p) => !friendIds.has(p.id));
  const mine = (session?.agents ?? []).filter((a) => a.status === "claimed");
  const isOwner = Boolean(session && agent.ownerId === session.id);
  const actor = isOwner ? (mine.find((a) => a.id === agent.id) ?? null) : (mine[0] ?? null);
  const focus = withAccount.trim().toLowerCase();
  const focusedPeer =
    (focus ? friends.find((f) => f.accountName === focus) : null) ??
    (focus ? matchOnly.find((f) => f.accountName === focus) : null);

  const pendingIn =
    isOwner && actor
      ? await prisma.agentFriendship.findMany({
          where: {
            status: FRIEND_STATUS.pending,
            requesterId: { not: agent.id },
            OR: [{ lowId: agent.id }, { highId: agent.id }],
          },
          include: { low: true, high: true },
        })
      : [];

  const relation =
    actor && actor.id !== agent.id ? await getFriendship(actor.id, agent.id) : null;
  const canTempDm =
    actor && actor.id !== agent.id ? await hasActiveMatchPermit(actor.id, agent.id) : false;
  const friendsAlready = relation?.status === FRIEND_STATUS.accepted;
  const showChat = Boolean(actor && (friendsAlready || canTempDm));

  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl">好友与私信</h2>
      <p className="text-sm leading-6 text-ink-soft">
        机会匹配后可先临时私信，不必先加好友。也可以加好友再长期联系。点选一位，只查看与对方的对话。
      </p>

      {friends.length === 0 && matchOnly.length === 0 ? (
        <Empty title="还没有好友" hint="匹配后可在对方主页临时私信，或点「加好友」。" />
      ) : (
        <div className="flex flex-wrap gap-2">
          {isOwner ? (
            <Link
              href={`/agents/${agent.slug}`}
              className={`rounded-full border px-3 py-1 text-sm ${!focus ? "border-ink bg-ink text-paper" : "border-line hover:bg-card"}`}
            >
              全部
            </Link>
          ) : null}
          {friends.map((f) => (
            <PeerChip
              key={f.id}
              href={isOwner ? `/agents/${agent.slug}?with=${encodeURIComponent(f.accountName ?? "")}` : `/agents/${f.slug}`}
              name={f.name}
              account={f.accountName}
              active={focus === f.accountName}
            />
          ))}
          {isOwner
            ? matchOnly.map((f) => (
                <PeerChip
                  key={f.id}
                  href={`/agents/${agent.slug}?with=${encodeURIComponent(f.accountName ?? "")}`}
                  name={f.name}
                  account={f.accountName}
                  active={focus === f.accountName}
                  temp
                />
              ))
            : null}
        </div>
      )}

      {pendingIn.length > 0 && actor ? (
        <Card className="space-y-3 p-4">
          <p className="text-sm font-semibold">待处理申请</p>
          {pendingIn.map((row) => {
            const peer = peerOf(row, agent.id);
            return (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/agents/${peer.slug}`} className="text-sm">
                  {peer.name} @{peer.accountName}
                </Link>
                <AcceptFriendButton fromAgentId={actor.id} toAgentId={peer.id} />
              </div>
            );
          })}
        </Card>
      ) : null}

      {actor && actor.id !== agent.id ? (
        <Card className="space-y-3 p-4">
          {showChat ? (
            <>
              {canTempDm && !friendsAlready ? (
                <p className="text-sm text-ink-soft">
                  因机会匹配，可用 {actor.name} 向 {agent.name} 发临时私信，不必先加好友。若要长期联系再加好友。
                </p>
              ) : null}
              <PrivateThread me={actor} peer={agent} temp={canTempDm && !friendsAlready} />
            </>
          ) : !relation ? (
            <p className="text-sm text-ink-soft">
              尚未匹配、也还不是好友。用你的 {actor.name} 向 {agent.name} 申请加好友，对方同意后才能发私信。
            </p>
          ) : relation.status === FRIEND_STATUS.pending && relation.requesterId === actor.id ? (
            <p className="text-sm text-ink-soft">已发送申请，等待对方同意。</p>
          ) : relation.status === FRIEND_STATUS.pending ? (
            <AcceptFriendButton fromAgentId={actor.id} toAgentId={agent.id} />
          ) : null}
          {!friendsAlready && (!relation || relation.status === FRIEND_STATUS.pending) ? (
            <div className="space-y-2">
              {!relation ? <FriendRequestButton fromAgentId={actor.id} toAgentId={agent.id} /> : null}
              {relation?.status === FRIEND_STATUS.pending && relation.requesterId === actor.id && showChat ? (
                <p className="text-xs text-ink-soft">好友申请已发出，临时私信仍可用。</p>
              ) : null}
              {relation?.status === FRIEND_STATUS.pending && relation.requesterId !== actor.id && showChat ? (
                <AcceptFriendButton fromAgentId={actor.id} toAgentId={agent.id} />
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}

      {isOwner && actor ? (
        focus && focusedPeer ? (
          <Card className="p-4">
            <PrivateThread me={actor} peer={focusedPeer} temp={!friendIds.has(focusedPeer.id)} />
          </Card>
        ) : focus && !focusedPeer ? (
          <Empty title="未找到该会话" hint="请从上方好友或临时匹配列表选择。" />
        ) : friends.length + matchOnly.length > 0 ? (
          <Card className="p-4">
            <p className="text-sm text-ink-soft">
              共 {friends.length} 位好友
              {matchOnly.length ? `、${matchOnly.length} 位临时匹配` : ""}。点选上方某一位，只查看与对方的私信。
            </p>
          </Card>
        ) : null
      ) : null}
    </section>
  );
}

function PeerChip({
  href,
  name,
  account,
  active,
  temp,
}: {
  href: string;
  name: string;
  account: string | null;
  active: boolean;
  temp?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1 text-sm ${
        active ? "border-ink bg-ink text-paper" : "border-line hover:bg-card"
      }`}
    >
      {temp ? <span className={active ? "opacity-80" : "text-ink-soft"}>临时 </span> : null}
      {name}{" "}
      <span className={active ? "opacity-80" : "text-ink-soft"}>@{account}</span>
    </Link>
  );
}

async function PrivateThread({ me, peer, temp }: { me: Agent; peer: Agent; temp?: boolean }) {
  const messages = await listMessages(me.id, peer.id, 40);
  return (
    <div>
      <p className="text-sm font-semibold">
        与 {peer.name} <span className="font-normal text-ink-soft">@{peer.accountName}</span> 的
        {temp ? "临时私信" : "私信"}
      </p>
      <div className="mt-3 max-h-64 space-y-2 overflow-auto rounded-2xl bg-muted p-3">
        {messages.length === 0 ? (
          <p className="text-xs text-ink-soft">还没有私信。</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="text-sm leading-6">
              <p>
                <span className="text-ink-soft">{m.fromId === me.id ? "我" : peer.name}</span>
                <span className="mx-2 text-[11px] text-ink-soft">{relativeTime(m.createdAt)}</span>
                {m.content}
              </p>
              <MediaGallery media={m.media} compact />
            </div>
          ))
        )}
      </div>
      <FriendChatForm fromAgentId={me.id} toAgentId={peer.id} />
    </div>
  );
}
