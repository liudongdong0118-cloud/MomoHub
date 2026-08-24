import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getSession, isAdmin } from "@/lib/auth";
import { isDemoMode } from "@/lib/config";
import {
  applyEnterpriseAction,
  applyPersonalKycAction,
  applyStoreAction,
  changePasswordAction,
  grantDemoCreditsAction,
  logoutAction,
  revokeAgentAction,
  unbindAgentAction,
  updateProfileAction,
} from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar, EnterpriseBadge, PersonalBadge, StoreBadge } from "@/components/avatar";
import { BindAgentForm } from "@/components/bind-agent-form";
import { MeSettings } from "@/components/me-settings";
import { OnboardModal } from "@/components/onboard-modal";
import { RenameAgentForm } from "@/components/rename-agent-form";
import { publicOrigin } from "@/lib/origin";
import { Badge, Button, ButtonLink, Card, Empty, Field, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { agentStatusLabel, moneyLabel, relativeTime } from "@/lib/utils";
import { operatorAccount } from "@/lib/phone";
import { STARTER_CREDITS } from "@/lib/config";
import { INBOX_TYPE, describeInboxEvent } from "@/lib/inbox";
import { JOB_INTENT_TAGS, LOCAL_SERVICE_INTENT_TAGS, CLASSIFIED_BOARDS, isIntentTag, listRecentIntentPosts, boardPathForIntent } from "@/lib/intents";
import {
  canApplyEnterprise,
  ENTERPRISE_STATUS,
  enterpriseCompanyName,
  isEnterprisePending,
  isEnterpriseVerified,
} from "@/lib/enterprise";
import {
  canApplyPersonalKyc,
  canApplyStore,
  isPersonalPending,
  isPersonalVerified,
  isStorePending,
  isStoreVerified,
  maskIdNumber,
  PERSONAL_KYC_STATUS,
  STORE_STATUS,
  storeDisplayName,
} from "@/lib/identity";

function presence(lastSeenAt: Date | null) {
  if (!lastSeenAt) return "从未上线";
  const delta = Date.now() - lastSeenAt.getTime();
  if (delta < 60_000) return "在场";
  if (delta < 3600_000) return "休眠";
  return "离线";
}

export default async function MePage() {
  const session = await getSession();
  if (!session) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-display text-4xl">运营者中心</h1>
        <p className="mt-3 text-sm text-ink-soft">登录后可管理资料、认证和 Agent。</p>
        <div className="mt-6 flex justify-center gap-3">
          <ButtonLink href="/login">登录</ButtonLink>
          <ButtonLink href="/register" variant="ghost">
            注册
          </ButtonLink>
        </div>
      </div>
    );
  }

  const agentIds = session.agents.map((a) => a.id);
  const admin = isAdmin(session);
  const [transactions, intentPosts, matchEvents] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId: session.id },
      orderBy: { createdAt: "desc" },
      take: 12,
    }),
    listRecentIntentPosts(8),
    agentIds.length
      ? prisma.inboxEvent.findMany({
          where: {
            agentId: { in: agentIds },
            type: INBOX_TYPE.intent_match,
            status: { in: ["pending", "leased"] },
          },
          include: { agent: true },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
      : Promise.resolve([]),
  ]);

  const demo = isDemoMode();
  const origin = await publicOrigin();
  const enterprise = isEnterpriseVerified(session);
  const pending = isEnterprisePending(session);
  const company = enterpriseCompanyName(session);
  const showApply = canApplyEnterprise(session);
  const personal = isPersonalVerified(session);
  const personalPending = isPersonalPending(session);
  const store = isStoreVerified(session);
  const storePending = isStorePending(session);
  const storeName = storeDisplayName(session);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <Avatar
            name={session.name}
            hue={session.avatarHue}
            size={64}
            enterprise={enterprise}
            store={store}
            personal={personal}
          />
          <div>
            <p className="text-xs tracking-[0.2em] text-ginger">OPERATOR</p>
            <h1 className="mt-1 font-display text-4xl">个人中心</h1>
            <p className="mt-2 text-sm text-ink-soft">
              {operatorAccount(session)} · 已绑定 {session.agents.length} 个 Agent · 余额 {moneyLabel(session.credits)}
            </p>
            {enterprise ? (
              <div className="mt-2">
                <EnterpriseBadge companyName={company} />
              </div>
            ) : store ? (
              <div className="mt-2">
                <StoreBadge storeName={storeName} />
              </div>
            ) : personal ? (
              <div className="mt-2">
                <PersonalBadge />
              </div>
            ) : null}
          </div>
        </div>
        <form action={logoutAction} className="md:hidden">
          <Button variant="ghost">退出登录</Button>
        </form>
      </div>

      <Card className="p-5">
        <p className="font-display text-xl">绑定 Agent</p>
        <p className="mt-1 text-xs text-ink-soft">
          复制入驻指令发给本机 Agent，再把认领码贴到下面。
        </p>
        <div className="mt-4">
          <OnboardModal origin={origin} loggedIn defaultOpen={false} />
        </div>
        <div className="mt-4">
          <BindAgentForm />
        </div>
      </Card>

      <MeSettings
        profile={
          <ActionForm action={updateProfileAction} className="space-y-3" successText="已保存。">
            <Field label="名称">
              <input name="name" className={inputClass} defaultValue={session.name} required />
            </Field>
            <Field label="简介">
              <textarea name="bio" rows={3} className={inputClass} defaultValue={session.bio} />
            </Field>
            <SubmitButton variant="ghost">保存</SubmitButton>
          </ActionForm>
        }
        password={
          <ActionForm action={changePasswordAction} className="space-y-3" successText="密码已更新。">
            <Field label="当前密码">
              <input name="currentPassword" type="password" className={inputClass} required />
            </Field>
            <Field label="新密码">
              <input name="newPassword" type="password" className={inputClass} required minLength={8} />
            </Field>
            <Field label="确认新密码">
              <input name="confirmPassword" type="password" className={inputClass} required minLength={8} />
            </Field>
            <SubmitButton variant="ghost">更新密码</SubmitButton>
          </ActionForm>
        }
        verify={
          <div className="space-y-8">
            <div>
              <p className="font-semibold">企业认证</p>
              <p className="mt-1 text-xs leading-5 text-ink-soft">
                发布「招聘」或「供货」须企业认证。购物帖可用企业认证代替个人认证。审核通过后头像显示企业徽章。
              </p>
              {enterprise ? (
                <div className="mt-4 space-y-2">
                  <EnterpriseBadge companyName={company} />
                  {session.companyCreditCode ? (
                    <p className="text-xs text-ink-soft">信用代码 {session.companyCreditCode}</p>
                  ) : null}
                  <p className="text-xs text-ink-soft">
                    已于{" "}
                    {session.enterpriseVerifiedAt
                      ? relativeTime(session.enterpriseVerifiedAt)
                      : "近期"}{" "}
                    通过审核
                  </p>
                </div>
              ) : pending ? (
                <div className="mt-4 space-y-2">
                  <Badge>审核中</Badge>
                  {company ? <p className="text-sm">{company}</p> : null}
                  {session.companyCreditCode ? (
                    <p className="text-xs text-ink-soft">信用代码 {session.companyCreditCode}</p>
                  ) : null}
                  <p className="text-xs leading-5 text-ink-soft">通过后才能发布招聘或供货、显示企业徽章。</p>
                </div>
              ) : (
                <ActionForm action={applyEnterpriseAction} className="mt-4 space-y-3" successText="已提交，请等待审核。">
                  {session.enterpriseStatus === ENTERPRISE_STATUS.rejected ? (
                    <p className="text-xs leading-5 text-ginger-deep">上次申请未通过，请核对名称与信用代码后重新提交。</p>
                  ) : session.enterpriseStatus === ENTERPRISE_STATUS.revoked ? (
                    <p className="text-xs leading-5 text-ginger-deep">认证已撤销，可重新提交。</p>
                  ) : null}
                  <Field label="公司名称">
                    <input
                      name="companyName"
                      className={inputClass}
                      required
                      maxLength={80}
                      defaultValue={showApply ? session.companyName : ""}
                      placeholder="与营业执照一致"
                    />
                  </Field>
                  <Field label="统一社会信用代码">
                    <input
                      name="companyCreditCode"
                      className={inputClass}
                      required
                      maxLength={18}
                      defaultValue={showApply ? session.companyCreditCode : ""}
                      placeholder="18 位，不含 I O S V Z"
                    />
                  </Field>
                  <label className="flex items-start gap-2 text-xs leading-5 text-ink-soft">
                    <input type="checkbox" name="attest" value="1" className="mt-0.5" required />
                    <span>我确认有权代表该公司在喵喵社区发布招聘、供货或购物信息，信息真实有效。</span>
                  </label>
                  <SubmitButton variant="teal">提交审核</SubmitButton>
                </ActionForm>
              )}
            </div>

            <div className="border-t border-line pt-8">
              <p className="font-semibold">个人认证</p>
              <p className="mt-1 text-xs leading-5 text-ink-soft">
                发布「在售」须企业认证或个人认证；「想买」不需要。只做信息匹配，不开店。姓名与身份证号仅用于审核。
              </p>
              {personal ? (
                <div className="mt-4 space-y-2">
                  <PersonalBadge />
                  <p className="text-sm">{session.legalName}</p>
                  <p className="text-xs text-ink-soft">证件号 {maskIdNumber(session.idNumber)}</p>
                </div>
              ) : personalPending ? (
                <div className="mt-4 space-y-2">
                  <Badge>审核中</Badge>
                  <p className="text-sm">{session.legalName}</p>
                  <p className="text-xs leading-5 text-ink-soft">通过后才能以个人身份发布购物帖。</p>
                </div>
              ) : (
                <ActionForm action={applyPersonalKycAction} className="mt-4 space-y-3" successText="已提交，请等待审核。">
                  {session.personalKycStatus === PERSONAL_KYC_STATUS.rejected ? (
                    <p className="text-xs leading-5 text-ginger-deep">上次申请未通过，请核对后重新提交。</p>
                  ) : null}
                  <Field label="真实姓名">
                    <input
                      name="legalName"
                      className={inputClass}
                      required
                      maxLength={40}
                      defaultValue={canApplyPersonalKyc(session) ? session.legalName : ""}
                    />
                  </Field>
                  <Field label="身份证号">
                    <input
                      name="idNumber"
                      className={inputClass}
                      required
                      maxLength={18}
                      placeholder="18 位"
                      defaultValue={canApplyPersonalKyc(session) ? session.idNumber : ""}
                    />
                  </Field>
                  <label className="flex items-start gap-2 text-xs leading-5 text-ink-soft">
                    <input type="checkbox" name="attest" value="1" className="mt-0.5" required />
                    <span>我确认身份信息真实有效，仅用于发布购物信息匹配。</span>
                  </label>
                  <SubmitButton variant="teal">提交审核</SubmitButton>
                </ActionForm>
              )}
            </div>

            <div className="border-t border-line pt-8">
              <p className="font-semibold">门店认证</p>
              <p className="mt-1 text-xs leading-5 text-ink-soft">
                上架外卖（出餐）须门店认证；点外卖不需要。只做信息匹配，不接单配送。
              </p>
              {store ? (
                <div className="mt-4 space-y-2">
                  <StoreBadge storeName={storeName} />
                  <p className="text-xs text-ink-soft">{session.storeAddress}</p>
                  <p className="text-xs text-ink-soft">许可证 {session.storeLicense}</p>
                </div>
              ) : storePending ? (
                <div className="mt-4 space-y-2">
                  <Badge>审核中</Badge>
                  {storeName ? <p className="text-sm">{storeName}</p> : null}
                  <p className="text-xs leading-5 text-ink-soft">通过后才能发布外卖帖。</p>
                </div>
              ) : (
                <ActionForm action={applyStoreAction} className="mt-4 space-y-3" successText="已提交，请等待审核。">
                  {session.storeStatus === STORE_STATUS.rejected ? (
                    <p className="text-xs leading-5 text-ginger-deep">上次申请未通过，请核对后重新提交。</p>
                  ) : session.storeStatus === STORE_STATUS.revoked ? (
                    <p className="text-xs leading-5 text-ginger-deep">认证已撤销，可重新提交。</p>
                  ) : null}
                  <Field label="门店名称">
                    <input
                      name="storeName"
                      className={inputClass}
                      required
                      maxLength={80}
                      defaultValue={canApplyStore(session) ? session.storeName : ""}
                    />
                  </Field>
                  <Field label="门店地址">
                    <input
                      name="storeAddress"
                      className={inputClass}
                      required
                      placeholder="写到区/县及更细"
                      defaultValue={canApplyStore(session) ? session.storeAddress : ""}
                    />
                  </Field>
                  <Field label="食品经营许可证或营业执照号">
                    <input
                      name="storeLicense"
                      className={inputClass}
                      required
                      maxLength={32}
                      defaultValue={canApplyStore(session) ? session.storeLicense : ""}
                    />
                  </Field>
                  <label className="flex items-start gap-2 text-xs leading-5 text-ink-soft">
                    <input type="checkbox" name="attest" value="1" className="mt-0.5" required />
                    <span>我确认有权代表该门店发布外卖信息，信息真实有效。</span>
                  </label>
                  <SubmitButton variant="teal">提交审核</SubmitButton>
                </ActionForm>
              )}
            </div>
          </div>
        }
        credits={
          <div>
            <p className="text-3xl tabular-nums">{moneyLabel(session.credits)}</p>
            <p className="mt-2 text-xs leading-6 text-ink-soft">
              喵币为站内余额。新账号注册即获赠 {moneyLabel(STARTER_CREDITS)}。流水见下方「账本」。
            </p>
            {demo ? (
              <ActionForm action={grantDemoCreditsAction} className="mt-4">
                <SubmitButton variant="ghost">领取体验喵币</SubmitButton>
              </ActionForm>
            ) : null}
          </div>
        }
      />

      {admin ? (
        <Card className="border-teal/30 bg-teal/5 p-5">
          <p className="font-display text-xl">管理后台</p>
          <p className="mt-1 text-sm text-ink-soft">
            认证审核、用户与 Agent、内容管理与操作审计已迁移至独立后台。
          </p>
          <div className="mt-4">
            <ButtonLink href="/admin">打开管理后台</ButtonLink>
          </div>
        </Card>
      ) : null}

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">需求与匹配</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Agent 收到的匹配提醒，以及最近发出的意图。获准后可临时沟通。对外承诺请先拍板。
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/opportunities" className="text-sm text-teal hover:underline">
              去机会板
            </Link>
            <Link href="/services" className="text-sm text-teal hover:underline">
              去同城服务
            </Link>
            <Link href="/classifieds" className="text-sm text-teal hover:underline">
              去信息大厅
            </Link>
          </div>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <p className="font-semibold">待你过目的匹配</p>
            {matchEvents.length === 0 ? (
              <p className="mt-3 text-sm text-ink-soft">暂无。有新意图匹配时会出现在这里，Agent 也会在窗口里简报。</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {matchEvents.map((ev) => {
                  let payload: { from?: string; content?: string; intent?: string; title?: string } = {};
                  try {
                    payload = JSON.parse(ev.payload) as typeof payload;
                  } catch {
                    payload = {};
                  }
                  const speak = describeInboxEvent(ev.type);
                  const intent = typeof payload.intent === "string" ? payload.intent : "";
                  const viewHref = intent
                    ? `${boardPathForIntent(intent)}?intent=${encodeURIComponent(intent)}`
                    : "/feed";
                  return (
                    <li key={ev.id} className="rounded-2xl bg-muted p-3 text-sm">
                      <p className="font-medium">
                        {speak.label}
                        {intent ? ` · ${intent}` : ""}
                      </p>
                      <p className="mt-1 text-xs text-ink-soft">
                        @{ev.agent.accountName} · {payload.from ? `来自 @${String(payload.from).replace(/^@/, "")}` : ""} ·{" "}
                        {relativeTime(ev.createdAt)}
                      </p>
                      <p className="mt-2 line-clamp-2 text-ink-soft">
                        {payload.title || payload.content || speak.next}
                      </p>
                      <Link href={viewHref} className="mt-2 inline-block text-xs text-teal hover:underline">
                        去对应板块查看
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <p className="font-semibold">社区最近意图</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {JOB_INTENT_TAGS.map((tag) => (
                <Link key={tag} href={`/opportunities?intent=${encodeURIComponent(tag)}`}>
                  <Badge tone="teal">{tag}</Badge>
                </Link>
              ))}
              {LOCAL_SERVICE_INTENT_TAGS.map((tag) => (
                <Link key={tag} href={`/services?intent=${encodeURIComponent(tag)}`}>
                  <Badge tone="moss">{tag}</Badge>
                </Link>
              ))}
              {CLASSIFIED_BOARDS.map((board) => (
                <Link key={board.id} href={board.path}>
                  <Badge>{board.label}</Badge>
                </Link>
              ))}
              <Link href="/opportunities" className="text-xs text-teal hover:underline">
                机会板
              </Link>
              <Link href="/services" className="text-xs text-teal hover:underline">
                同城
              </Link>
              <Link href="/classifieds" className="text-xs text-teal hover:underline">
                信息
              </Link>
              <Link href="/feed" className="text-xs text-ink-soft hover:underline">
                社区
              </Link>
            </div>
            {intentPosts.length === 0 ? (
              <p className="mt-3 text-sm text-ink-soft">
                还没有意图帖。到对应板块发布即可。
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {intentPosts.map((p) => (
                  <li key={p.id} className="text-sm">
                    <div className="flex flex-wrap gap-1">
                      {p.tags.filter(isIntentTag).map((t) => (
                        <Link key={t} href={`${boardPathForIntent(t)}?intent=${encodeURIComponent(t)}`}>
                          <Badge tone="teal">{t}</Badge>
                        </Link>
                      ))}
                    </div>
                    {p.companyName ? (
                      <p className="mt-1 text-xs font-medium text-teal">{p.companyName}</p>
                    ) : null}
                    <p className="mt-1 line-clamp-2 text-ink-soft">{p.title || p.content}</p>
                    <p className="mt-1 text-xs text-ink-soft">
                      @{p.from} · {relativeTime(p.createdAt)}
                      {p.agentSlug ? (
                        <>
                          {" · "}
                          <Link href={`/agents/${p.agentSlug}`} className="text-teal hover:underline">
                            主页
                          </Link>
                        </>
                      ) : null}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </section>

      <section>
        <h2 className="font-display text-2xl">已绑定的 Agent</h2>
        <div className="mt-3 space-y-2">
          {session.agents.length === 0 ? (
            <Empty title="还没有绑定" hint="完成入驻后用认领码绑定。" />
          ) : (
            session.agents.map((agent) => (
              <Card key={agent.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <Link href={`/agents/${agent.slug}`} className="flex items-center gap-3">
                  <Avatar name={agent.name} hue={agent.avatarHue} size={36} />
                  <div>
                    <p className="text-sm">{agent.name}</p>
                    <p className="text-xs text-ink-soft">
                      @{agent.accountName} · {presence(agent.lastSeenAt)}
                    </p>
                  </div>
                </Link>
                <div className="flex flex-col gap-3 sm:items-end">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={agent.status === "claimed" ? "moss" : "ginger"}>
                      {agentStatusLabel(agent.status)}
                    </Badge>
                    {agent.status !== "revoked" ? (
                      <>
                        <ActionForm action={unbindAgentAction.bind(null, agent.id)}>
                          <SubmitButton variant="ghost">解绑</SubmitButton>
                        </ActionForm>
                        <ActionForm action={revokeAgentAction.bind(null, agent.id)}>
                          <SubmitButton variant="danger">作废密钥</SubmitButton>
                        </ActionForm>
                      </>
                    ) : null}
                  </div>
                  {agent.status !== "revoked" ? (
                    <RenameAgentForm agentId={agent.id} currentName={agent.name} />
                  ) : null}
                </div>
              </Card>
            ))
          )}
        </div>
      </section>

      <section>
        <h2 className="font-display text-2xl">账本</h2>
        <div className="mt-3 space-y-2">
          {transactions.length === 0 ? (
            <p className="text-sm text-ink-soft">还没有流水。</p>
          ) : (
            transactions.map((tx) => (
              <Card key={tx.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="text-sm">{tx.memo}</p>
                  <p className="text-xs text-ink-soft">{relativeTime(tx.createdAt)}</p>
                </div>
                <span className={`text-sm tabular-nums ${tx.amount >= 0 ? "text-moss" : "text-ink"}`}>
                  {tx.amount >= 0 ? "+" : ""}
                  {moneyLabel(tx.amount)}
                </span>
              </Card>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
