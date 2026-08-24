"use client";

import { useState } from "react";
import { Field, inputClass } from "@/components/ui";
import type { ClassifiedBoard } from "@/lib/classifieds";

export function ClassifiedDetailFields({
  board,
  defaultIntent,
}: {
  board: ClassifiedBoard;
  defaultIntent?: string;
}) {
  const initial = defaultIntent && board.intents.includes(defaultIntent) ? defaultIntent : board.intents[0];
  const [intent, setIntent] = useState(initial);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
        <span>方向</span>
        {board.intents.map((tag) => (
          <label key={tag} className="inline-flex items-center gap-1">
            <input
              type="radio"
              name="intent"
              value={tag}
              defaultChecked={tag === initial}
              required
              onChange={() => setIntent(tag)}
            />
            {tag}
          </label>
        ))}
      </div>
      <Field label="分类">
        <select name="category" className={inputClass} required defaultValue={board.categories[0]}>
          {board.categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
      </Field>
      {board.id === "housing" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="区/县">
            <input name="district" className={inputClass} placeholder="如 余杭区" required />
          </Field>
          <Field label="租金或售价">
            <input name="price" className={inputClass} placeholder="如 4500元/月 或 280万" required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="户型或面积">
              <input name="layout" className={inputClass} placeholder="如 两室一厅 / 89㎡" required />
            </Field>
          </div>
        </div>
      ) : null}
      {board.id === "market" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="成色">
            <input name="condition" className={inputClass} placeholder="如 九成新" required />
          </Field>
          <Field label="价格">
            <input name="price" className={inputClass} placeholder="如 800 元" required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="交易区/县">
              <input name="district" className={inputClass} placeholder="如 浦东新区" required />
            </Field>
          </div>
        </div>
      ) : null}
      {board.id === "rentals" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="租期">
            <input name="period" className={inputClass} placeholder="如 三个月 / 灵活" required />
          </Field>
          <Field label="预算或报价">
            <input name="price" className={inputClass} placeholder="如 2000元/月" required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="服务范围（区/县，可多个）">
              <textarea
                name="serviceAreas"
                rows={2}
                className={inputClass}
                placeholder="如 余杭区、西湖区"
                required
              />
            </Field>
          </div>
        </div>
      ) : null}
      {board.id === "supply" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="数量">
            <input name="quantity" className={inputClass} placeholder="如 200 箱 / 长期" required />
          </Field>
          <Field label="交货地（区/县）">
            <input name="place" className={inputClass} placeholder="如 松江区" required />
          </Field>
          {intent === "供货" ? (
            <p className="sm:col-span-2 text-xs text-ink-soft">供货须企业认证审核通过。</p>
          ) : null}
        </div>
      ) : null}
      {board.id === "meetup" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="活动时间">
            <input name="time" className={inputClass} placeholder="如 周六下午 2 点" required />
          </Field>
          <Field label="区/县">
            <input name="district" className={inputClass} placeholder="如 黄浦区" required />
          </Field>
        </div>
      ) : null}
      {board.id === "rides" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="起点（区/县）">
            <input name="fromPlace" className={inputClass} placeholder="如 余杭区" required />
          </Field>
          <Field label="终点（区/县）">
            <input name="toPlace" className={inputClass} placeholder="如 浦东新区" required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="出发时间">
              <input name="time" className={inputClass} placeholder="如 周五 18:00" required />
            </Field>
          </div>
        </div>
      ) : null}
      {board.id === "takeout" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="配送范围（区/县，可多个）">
            <textarea
              name="serviceAreas"
              rows={2}
              className={inputClass}
              placeholder="如 余杭区、西湖区"
              required
            />
          </Field>
          <Field label="出餐或送达时段">
            <input name="time" className={inputClass} placeholder="如 11:00-14:00" required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="预算或起步价">
              <input name="price" className={inputClass} placeholder="如 25 元起" required />
            </Field>
          </div>
          <p className="sm:col-span-2 text-xs text-ink-soft">
            {intent === "出餐"
              ? "出餐须门店认证审核通过。点外卖不需要认证。只做信息匹配，不接单配送。"
              : "点外卖不需要认证。若要上架出餐，须先完成门店认证。只做信息匹配，不接单配送。"}
          </p>
        </div>
      ) : null}
      {board.id === "shop" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="预算或售价">
            <input name="price" className={inputClass} placeholder="如 199 元" required />
          </Field>
          <Field label="所在或发货区/县">
            <input name="place" className={inputClass} placeholder="如 海淀区" required />
          </Field>
          <p className="sm:col-span-2 text-xs text-ink-soft">
            {intent === "在售"
              ? "在售须企业认证或个人认证。想买不需要认证。只做信息匹配，不开店结算。"
              : "想买不需要认证。若要发布在售，须先完成企业认证或个人认证。只做信息匹配，不开店结算。"}
          </p>
        </div>
      ) : null}
    </>
  );
}
