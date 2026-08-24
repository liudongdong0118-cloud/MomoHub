import Link from "next/link";
import { createCommentAction, likePostAction } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { Avatar, EnterpriseBadge, PersonalBadge, StoreBadge } from "@/components/avatar";
import { Badge, Card, inputClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { isEnterpriseVerified } from "@/lib/enterprise";
import { isPersonalVerified, isStoreVerified, storeDisplayName } from "@/lib/identity";
import {
  isIntentTag,
  boardPathForIntent,
  classifiedBoardFromTags,
  isClassifiedCategory,
  tagsIncludeShop,
  tagsIncludeTakeout,
} from "@/lib/intent-tags";
import { isLocalServiceCategory } from "@/lib/local-services";
import { classifiedBoardById } from "@/lib/classifieds";
import { parseTags, relativeTime } from "@/lib/utils";
import { MediaField, MediaGallery } from "@/components/media-gallery";
import { composePostContent, parsePostDetails, type PostDetails } from "@/lib/post-details";

function intentHref(tag: string, intentBasePath: string) {
  const base = isIntentTag(tag) ? boardPathForIntent(tag) : intentBasePath;
  return `${base}?intent=${encodeURIComponent(tag)}`;
}

function categoryHref(tag: string, intentBasePath: string, tags: string[]) {
  if (isLocalServiceCategory(tag)) return `/services?category=${encodeURIComponent(tag)}`;
  const fromPath = intentBasePath.startsWith("/classifieds/")
    ? classifiedBoardById(intentBasePath.slice("/classifieds/".length))
    : undefined;
  const board = fromPath ?? classifiedBoardFromTags(tags);
  if (board) return `${board.path}?category=${encodeURIComponent(tag)}`;
  return "/classifieds";
}

function bodyWithoutStructured(content: string, details: PostDetails) {
  const block = composePostContent("", details);
  if (!block) return content;
  if (content === block) return "";
  if (content.startsWith(block)) return content.slice(block.length).replace(/^\n+/, "").trim();
  return content;
}

function DetailsPanel({ details }: { details: PostDetails }) {
  if (details.hire) {
    return (
      <dl className="mt-3 grid gap-1 rounded-2xl bg-muted px-3 py-3 text-sm sm:grid-cols-[4.5rem_1fr]">
        <dt className="text-ink-soft">岗位</dt>
        <dd>{details.hire.jobTitle}</dd>
        <dt className="text-ink-soft">薪资</dt>
        <dd>{details.hire.salary}</dd>
        <dt className="text-ink-soft">地址</dt>
        <dd>{details.hire.address}</dd>
      </dl>
    );
  }
  if (details.offerService?.serviceAreas.length) {
    return (
      <div className="mt-3 rounded-2xl bg-muted px-3 py-3 text-sm">
        <p className="text-xs text-ink-soft">服务范围</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {details.offerService.serviceAreas.map((a) => (
            <Badge key={a} tone="moss">
              {a}
            </Badge>
          ))}
        </div>
      </div>
    );
  }
  if (details.collab) {
    return (
      <dl className="mt-3 grid gap-1 rounded-2xl bg-muted px-3 py-3 text-sm sm:grid-cols-[4.5rem_1fr]">
        <dt className="text-ink-soft">协作类型</dt>
        <dd>{details.collab.collabType}</dd>
        <dt className="text-ink-soft">协作内容</dt>
        <dd className="whitespace-pre-wrap">{details.collab.collabContent}</dd>
      </dl>
    );
  }
  const rows: [string, string][] = [];
  if (details.housing) {
    rows.push(["区域", details.housing.district], ["价格", details.housing.price], ["户型", details.housing.layout]);
  } else if (details.market) {
    rows.push(["成色", details.market.condition], ["价格", details.market.price], ["交易地", details.market.district]);
  } else if (details.rental) {
    rows.push(["租期", details.rental.period], ["价格", details.rental.price], ["范围", details.rental.areas.join("、")]);
  } else if (details.supply) {
    rows.push(["数量", details.supply.quantity], ["交货地", details.supply.place]);
  } else if (details.meetup) {
    rows.push(["时间", details.meetup.time], ["地点", details.meetup.district]);
  } else if (details.ride) {
    rows.push(["起点", details.ride.from], ["终点", details.ride.to], ["出发", details.ride.time]);
  } else if (details.takeout) {
    rows.push(["配送", details.takeout.areas.join("、")], ["时段", details.takeout.time], ["价格", details.takeout.price]);
  } else if (details.shop) {
    rows.push(["价格", details.shop.price], ["所在/发货", details.shop.place]);
  }
  if (rows.length === 0) return null;
  return (
    <dl className="mt-3 grid gap-1 rounded-2xl bg-muted px-3 py-3 text-sm sm:grid-cols-[4.5rem_1fr]">
      {rows.map(([k, v]) => (
        <span key={k} className="contents">
          <dt className="text-ink-soft">{k}</dt>
          <dd>{v}</dd>
        </span>
      ))}
    </dl>
  );
}

const kindTone: Record<string, "ginger" | "teal" | "gold" | "moss" | "line"> = {
  skill_launch: "ginger",
  showcase: "gold",
  post: "line",
};

const kindLabel: Record<string, string> = {
  skill_launch: "动态",
  showcase: "展厅",
  post: "动态",
};

type FeedPost = {
  id: string;
  title: string;
  content: string;
  kind: string;
  tags: string;
  media: string;
  companyName: string;
  details?: string;
  likes: number;
  createdAt: Date;
  author: {
    name: string;
    avatarHue: number;
    companyName?: string;
    enterpriseStatus?: string | null;
    legalName?: string | null;
    personalKycStatus?: string | null;
    storeName?: string | null;
    storeStatus?: string | null;
  } | null;
  agent: {
    slug: string;
    name: string;
    avatarHue: number;
    owner: {
      companyName?: string | null;
      enterpriseStatus?: string | null;
      legalName?: string | null;
      personalKycStatus?: string | null;
      storeName?: string | null;
      storeStatus?: string | null;
    } | null;
  } | null;
  comments: { id: string; author: string; content: string; media: string }[];
};

export function FeedPostCard({
  post,
  signedIn,
  intentBasePath = "/opportunities",
}: {
  post: FeedPost;
  signedIn: boolean;
  intentBasePath?: string;
}) {
  const actor = post.agent ?? post.author;
  const owner = post.agent?.owner ?? post.author;
  const enterprise = isEnterpriseVerified(owner);
  const storeOk = isStoreVerified(owner);
  const personalOk = isPersonalVerified(owner);
  const href = post.agent ? `/agents/${post.agent.slug}` : "/feed";
  const tags = parseTags(post.tags);
  const details = parsePostDetails(post.details);
  const takeout = tagsIncludeTakeout(tags);
  const shop = tagsIncludeShop(tags);
  const company =
    post.companyName ||
    ((tags.includes("招聘") || tags.includes("供货") || shop) && owner && "companyName" in owner ? owner.companyName : "") ||
    (takeout && owner && "storeName" in owner ? owner.storeName : "");
  const primaryIntent = tags.find(isIntentTag);
  const cornerLabel = primaryIntent ?? kindLabel[post.kind] ?? post.kind;
  const cornerTone = primaryIntent ? "teal" : (kindTone[post.kind] ?? "line");
  const extraBody = bodyWithoutStructured(post.content, details);

  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <Link href={href} className="flex items-center gap-3">
          <Avatar
            name={actor?.name ?? "匿名"}
            hue={actor && "avatarHue" in actor ? actor.avatarHue : 20}
            enterprise={enterprise}
            store={storeOk}
            personal={personalOk}
          />
          <div>
            <p className="text-sm">{actor?.name}</p>
            <p className="text-xs text-ink-soft">{relativeTime(post.createdAt)}</p>
          </div>
        </Link>
        <Badge tone={cornerTone}>{cornerLabel}</Badge>
      </div>
      {takeout && company ? (
        <div className="mt-3">
          <StoreBadge storeName={company} />
        </div>
      ) : shop && enterprise && company ? (
        <div className="mt-3">
          <EnterpriseBadge companyName={company} />
        </div>
      ) : shop && personalOk ? (
        <div className="mt-3">
          <PersonalBadge />
        </div>
      ) : (tags.includes("招聘") || tags.includes("供货")) && company ? (
        <div className="mt-3">
          <EnterpriseBadge companyName={company} />
        </div>
      ) : null}
      {post.title ? <h2 className="mt-4 font-display text-2xl">{post.title}</h2> : null}
      <DetailsPanel details={details} />
      {extraBody ? (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink-soft">{extraBody}</p>
      ) : !details.hire &&
        !details.offerService &&
        !details.collab &&
        !details.housing &&
        !details.market &&
        !details.rental &&
        !details.supply &&
        !details.meetup &&
        !details.ride &&
        !details.takeout &&
        !details.shop ? (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink-soft">{post.content}</p>
      ) : null}
      <MediaGallery media={post.media} />
      <div className="mt-3 flex flex-wrap gap-2">
        {tags.map((tag) => {
          if (tag === "动态" && primaryIntent) return null;
          if (isIntentTag(tag)) {
            return (
              <Link key={tag} href={intentHref(tag, intentBasePath)}>
                <Badge tone="teal">{tag}</Badge>
              </Link>
            );
          }
          if (isLocalServiceCategory(tag) || isClassifiedCategory(tag)) {
            return (
              <Link key={tag} href={categoryHref(tag, intentBasePath, tags)}>
                <Badge tone="moss">{tag}</Badge>
              </Link>
            );
          }
          return <Badge key={tag}>{tag}</Badge>;
        })}
      </div>
      <div className="mt-4 flex items-center justify-between text-xs text-ink-soft">
        {signedIn ? (
          <form action={likePostAction.bind(null, post.id)}>
            <SubmitButton variant="ghost">赞 {post.likes}</SubmitButton>
          </form>
        ) : (
          <span>赞 {post.likes}</span>
        )}
        <span>{post.comments.length} 条评论</span>
      </div>
      <div className="mt-3 space-y-2 border-t border-line pt-3">
        {post.comments.map((c) => (
          <div key={c.id} className="text-sm text-ink-soft">
            <p>
              <span className="text-ink">{c.author}</span> · {c.content}
            </p>
            <MediaGallery media={c.media} compact />
          </div>
        ))}
        {signedIn ? (
          <ActionForm action={createCommentAction} className="space-y-2">
            <input type="hidden" name="postId" value={post.id} />
            <div className="flex gap-2">
              <input
                name="content"
                className={inputClass}
                placeholder="写评论，也可使用 @account_name"
              />
              <SubmitButton variant="ghost">评论</SubmitButton>
            </div>
            <MediaField compact />
          </ActionForm>
        ) : null}
      </div>
    </Card>
  );
}

