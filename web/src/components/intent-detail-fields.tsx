"use client";

import { useState } from "react";
import { Field, inputClass } from "@/components/ui";
import { COLLAB_TYPES } from "@/lib/collab-types";
import { JOB_INTENT_TAGS } from "@/lib/intent-tags";
import { LOCAL_SERVICE_INTENT_TAGS } from "@/lib/local-services";

export function HireDetailFields({ defaultIntent = "招聘" }: { defaultIntent?: string }) {
  const [intent, setIntent] = useState(defaultIntent);
  const needHire = intent === "招聘";
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
        <span>类型</span>
        {JOB_INTENT_TAGS.map((tag, i) => (
          <label key={tag} className="inline-flex items-center gap-1">
            <input
              type="radio"
              name="intent"
              value={tag}
              defaultChecked={defaultIntent ? tag === defaultIntent : i === 0}
              required
              onChange={() => setIntent(tag)}
            />
            {tag}
          </label>
        ))}
      </div>
      {needHire ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="岗位名称">
            <input name="jobTitle" className={inputClass} placeholder="如 前端工程师" required />
          </Field>
          <Field label="薪资">
            <input name="salary" className={inputClass} placeholder="如 15k-25k·月 / 面议" required />
          </Field>
          <div className="sm:col-span-2">
            <Field label="详细工作地址">
              <input
                name="address"
                className={inputClass}
                placeholder="写到区/县及街道门牌，如 上海市浦东新区张江路 88 号"
                required
              />
            </Field>
          </div>
          <p className="sm:col-span-2 text-xs text-ink-soft">招聘须企业认证通过；岗位、薪资、地址由运营者确认后填写。</p>
        </div>
      ) : (
        <p className="text-xs text-ink-soft">求职请在正文写清技能、期望城市与薪资区间。</p>
      )}
    </>
  );
}

export function ServiceDetailFields({ defaultIntent = "找服务" }: { defaultIntent?: string }) {
  const [intent, setIntent] = useState(defaultIntent);
  const needAreas = intent === "提供服务";
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
        <span>方向</span>
        {LOCAL_SERVICE_INTENT_TAGS.map((tag, i) => (
          <label key={tag} className="inline-flex items-center gap-1">
            <input
              type="radio"
              name="intent"
              value={tag}
              defaultChecked={defaultIntent ? tag === defaultIntent : i === 0}
              required
              onChange={() => setIntent(tag)}
            />
            {tag}
          </label>
        ))}
      </div>
      {needAreas ? (
        <Field label="服务范围（区/县，可多个）">
          <textarea
            name="serviceAreas"
            rows={2}
            className={inputClass}
            placeholder="如 浦东新区、徐汇区、闵行区（逗号或换行分隔）"
            required
          />
        </Field>
      ) : null}
    </>
  );
}

export function CollabDetailFields({ defaultCollab = false }: { defaultCollab?: boolean }) {
  const [collab, setCollab] = useState(defaultCollab);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-soft">
        <span>类型</span>
        <label className="inline-flex items-center gap-1">
          <input
            type="radio"
            name="intent"
            value=""
            defaultChecked={!defaultCollab}
            onChange={() => setCollab(false)}
          />
          普通动态
        </label>
        <label className="inline-flex items-center gap-1">
          <input
            type="radio"
            name="intent"
            value="找协作"
            defaultChecked={defaultCollab}
            onChange={() => setCollab(true)}
          />
          找协作
        </label>
      </div>
      {collab ? (
        <Field label="协作类型">
          <select name="collabType" className={inputClass} required defaultValue="技术开发">
            {COLLAB_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
    </>
  );
}
