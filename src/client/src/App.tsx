import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Data = ApiResponse<typeof api, "listAll">;
type Rec = Data["records"][number];
type ModuleKey = Rec["module"];

const TABS: { key: ModuleKey; label: string; sub: string }[] = [
  { key: "finance", label: "财务记账", sub: "账户 · 信用卡 · 收支" },
  { key: "freight", label: "货运日报", sub: "点呼 · 营业额 · 经费" },
  { key: "campus", label: "校园时刻", sub: "设施开放 · 车站时刻" },
  { key: "visit", label: "就医记录", sub: "诊察 · 处方 · 复诊" },
  { key: "manual", label: "医疗手册", sub: "过敏 · 用药 · 急救" },
];

type Field = { key: string; label: string; type?: "text" | "date" | "number" | "time" | "select" | "textarea"; options?: string[]; detail?: boolean; placeholder?: string };
const F = (key: string, label: string, extra: Partial<Field> = {}): Field => ({ key, label, ...extra });
const D = (key: string, label: string, extra: Partial<Field> = {}): Field => ({ key, label, detail: true, ...extra });

const FORMS: Record<string, { label: string; fields: Field[] }> = {
  "finance:account": { label: "账户", fields: [
    F("title", "账户昵称", { placeholder: "如：工资卡 / 日常信用卡（不要填卡号）" }),
    F("category", "类型", { type: "select", options: ["银行卡", "信用卡", "现金", "电子钱包", "其他"] }),
    D("org", "机构", { placeholder: "如：某银行" }),
    D("billingDay", "账单日（信用卡）", { type: "number", placeholder: "如：5" }),
    D("repayDay", "还款日（信用卡）", { type: "number", placeholder: "如：25" }),
    D("limit", "额度（元，可选）", { type: "number" }),
    F("notes", "备注", { type: "textarea" }),
  ]},
  "finance:txn": { label: "收支", fields: [
    F("title", "事项", { placeholder: "如：超市采购 / 工资入账" }),
    F("date", "日期", { type: "date" }),
    F("status", "收支", { type: "select", options: ["支出", "收入"] }),
    F("amount", "金额（元）", { type: "number" }),
    F("category", "分类", { type: "select", options: ["餐饮日用", "交通", "住房", "工资", "经营收入", "医疗", "教育", "娱乐", "其他"] }),
    D("account", "账户昵称", { placeholder: "与账户昵称一致便于汇总" }),
    F("notes", "备注", { type: "textarea" }),
  ]},
  "freight:rollcall": { label: "点呼日报", fields: [
    F("title", "标题", { placeholder: "如：出车前点呼" }),
    F("date", "日期", { type: "date" }),
    F("category", "时段", { type: "select", options: ["出车前", "收车后"] }),
    F("status", "状态", { type: "select", options: ["正常", "异常"] }),
    D("alcohol", "酒精检测", { placeholder: "如：0.00" }),
    D("sleep", "睡眠（小时）", { type: "number" }),
    D("health", "健康状态", { placeholder: "如：良好 / 疲劳" }),
    D("vehicle", "车辆检查", { placeholder: "轮胎/灯光/油液…" }),
    D("odometer", "里程表（km）", { type: "number" }),
    F("notes", "异常说明 / 备注", { type: "textarea" }),
  ]},
  "freight:revenue": { label: "营业额", fields: [
    F("title", "线路 / 任务", { placeholder: "如：城配线路 A" }),
    F("date", "日期", { type: "date" }),
    F("amount", "营业额（元）", { type: "number" }),
    F("category", "类型", { type: "select", options: ["配送", "搬家", "长途", "包车", "其他"] }),
    F("status", "结算", { type: "select", options: ["待结算", "已结算"] }),
    D("client", "客户"), D("km", "里程（km）", { type: "number" }), D("trips", "趟数", { type: "number" }),
    F("notes", "备注", { type: "textarea" }),
  ]},
  "freight:expense": { label: "经费账单", fields: [
    F("title", "事项", { placeholder: "如：加油 / 高速费" }),
    F("date", "日期", { type: "date" }),
    F("amount", "金额（元）", { type: "number" }),
    F("category", "类别", { type: "select", options: ["燃油", "过路费", "停车", "维修保养", "保险", "其他"] }),
    F("status", "票据", { type: "select", options: ["待开票", "已开票", "已报销"] }),
    D("invoice", "发票号（可选）"),
    F("notes", "备注", { type: "textarea" }),
  ]},
  "campus:facility": { label: "设施", fields: [
    F("title", "设施名称", { placeholder: "如：图书馆" }),
    F("category", "类别", { type: "select", options: ["学习", "餐饮", "运动", "医疗", "行政", "其他"] }),
    D("open", "开放时间", { type: "time" }), D("close", "关闭时间", { type: "time" }),
    D("place", "地点"), D("days", "开放日", { placeholder: "如：周一至周五" }),
    F("notes", "备注", { type: "textarea" }),
  ]},
  "campus:timetable": { label: "车站时刻", fields: [
    F("title", "车站", { placeholder: "如：校门口站" }),
    D("line", "线路", { placeholder: "如：1路 / 校车A线" }),
    D("time", "发车时刻", { type: "time" }),
    F("status", "方向", { placeholder: "如：进城方向" }),
    F("category", "交通方式", { type: "select", options: ["公交", "校车", "地铁", "班车", "其他"] }),
    F("notes", "备注", { type: "textarea" }),
  ]},
  "visit:visit": { label: "就医记录", fields: [
    F("title", "医院 / 诊所"), F("date", "就诊日期", { type: "date" }),
    F("category", "科室", { placeholder: "如：内科" }),
    D("doctor", "医生"), D("symptoms", "症状", { type: "textarea" }),
    D("diagnosis", "诊断", { type: "textarea" }), D("prescription", "处方 / 医嘱", { type: "textarea" }),
    D("next", "复诊日期", { type: "date" }),
    F("amount", "费用（元）", { type: "number" }),
    F("status", "状态", { type: "select", options: ["已完成", "待复诊", "已预约"] }),
    F("notes", "备注", { type: "textarea" }),
  ]},
  "manual:entry": { label: "手册条目", fields: [
    F("title", "条目标题", { placeholder: "如：过敏史 / 常用药" }),
    F("category", "类别", { type: "select", options: ["过敏", "慢病", "用药", "疫苗", "急救", "注意事项", "其他"] }),
    D("content", "内容", { type: "textarea", placeholder: "写清关键信息，打印版会完整呈现" }),
    F("notes", "备注", { type: "textarea" }),
  ]},
};

const today = () => new Date().toISOString().slice(0, 10);
const money = (n: number) => `¥${n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function detail(r: Rec): Record<string, string> {
  try { const v = JSON.parse(r.detail) as Record<string, unknown>; return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, String(val ?? "")])); }
  catch { return {}; }
}
const inputCls = "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--text)]";
const btnCls = "rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)] disabled:opacity-50";
const ghostCls = "rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] disabled:opacity-50";

export function App() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["all"], queryFn: () => api.listAll({}) });
  const [tab, setTab] = useState<ModuleKey>("finance");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ module: ModuleKey; kind: string; id?: number } | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [printMode, setPrintMode] = useState(false);
  const [editProfile, setEditProfile] = useState(false);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["all"] });

  const save = useMutation({
    mutationFn: (args: Parameters<typeof api.saveRecord>[0]) => api.saveRecord(args),
    onSuccess: () => { setEditing(null); setNotice("已保存"); invalidate(); },
    onError: (e) => setFormErr(e instanceof Error ? e.message : "保存失败"),
  });
  const del = useMutation({ mutationFn: (id: number) => api.deleteRecord({ id }), onSuccess: () => { setConfirmDel(null); setNotice("已删除"); invalidate(); }, onError: () => setNotice("删除失败，请重试") });
  const seed = useMutation({ mutationFn: () => api.seedExamples({}), onSuccess: (r) => { setNotice(r.count ? `已载入 ${r.count} 条示例` : "示例已存在"); invalidate(); }, onError: () => setNotice("载入示例失败") });
  const clearEx = useMutation({ mutationFn: () => api.clearExamples({}), onSuccess: () => { setNotice("示例已清空"); invalidate(); }, onError: () => setNotice("清空失败") });

  const records = useMemo(() => q.data?.records ?? [], [q.data]);
  const profile = q.data?.profile ?? null;
  const byModule = (m: ModuleKey) => records.filter((r) => r.module === m);
  const hasExample = records.some((r) => r.isExample === 1);

  const month = today().slice(0, 7);
  const txns = byModule("finance").filter((r) => r.kind === "txn");
  const monthTxns = txns.filter((r) => r.date.startsWith(month));
  const income = monthTxns.filter((r) => r.status === "收入").reduce((s, r) => s + (r.amount ?? 0), 0);
  const expense = monthTxns.filter((r) => r.status === "支出").reduce((s, r) => s + (r.amount ?? 0), 0);
  const freightToday = byModule("freight").filter((r) => r.date === today());
  const rollcallToday = freightToday.some((r) => r.kind === "rollcall");
  const nowHM = new Date().toTimeString().slice(0, 5);
  const openFacilities = byModule("campus").filter((r) => r.kind === "facility" && detail(r).open && detail(r).close && (detail(r).open ?? "") <= nowHM && nowHM <= (detail(r).close ?? ""));
  const nextVisit = byModule("visit").map((r) => detail(r).next ?? "").filter((d) => d >= today()).sort()[0];

  function openForm(module: ModuleKey, kind: string, rec?: Rec) {
    const cfg = FORMS[`${module}:${kind}`];
    const init: Record<string, string> = {};
    const d = rec ? detail(rec) : {};
    for (const f of cfg?.fields ?? []) {
      init[f.key] = f.detail ? (d[f.key] ?? "") : f.key === "amount" ? (rec?.amount != null ? String(rec.amount) : "") : String((rec as unknown as Record<string, unknown> | undefined)?.[f.key] ?? "");
      if (!rec && f.key === "date") init[f.key] = today();
      if (!rec && f.type === "select" && f.options?.[0]) init[f.key] = f.options[0];
      if (!rec && module === "freight" && kind === "rollcall" && f.key === "title") init[f.key] = "出车前点呼";
    }
    setForm(init); setFormErr(""); setEditing({ module, kind, id: rec?.id });
  }

  function submitForm(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const cfg = FORMS[`${editing.module}:${editing.kind}`];
    if (!form.title?.trim()) { setFormErr("请填写名称"); return; }
    const det: Record<string, string> = {};
    for (const f of cfg?.fields ?? []) if (f.detail) det[f.key] = form[f.key] ?? "";
    save.mutate({
      id: editing.id, module: editing.module, kind: editing.kind,
      title: form.title.trim(), date: form.date ?? "",
      amount: form.amount ? Number(form.amount) : null,
      category: form.category ?? "", status: form.status ?? "",
      detail: JSON.stringify(det), notes: form.notes ?? "",
    });
  }

  if (q.isPending) return <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--dim)]">加载中…</div>;
  if (q.error) return <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--red)]">加载失败，请下拉重试。</div>;
  if (!profile || editProfile) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <ProfileForm initial={profile} onDone={() => { setEditProfile(false); invalidate(); }} onCancel={profile ? () => setEditProfile(false) : undefined} seedExamples={() => seed.mutateAsync()} />
      </div>
    );
  }

  const list = byModule(tab).filter((r) => !search || `${r.title}${r.category}${r.status}${r.notes}`.includes(search));

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 pb-24">
        <header className="pt-5">
          <p className="text-sm text-[var(--dim)]">{profile.city ? `${profile.city} · ` : ""}{profile.role || "行业工作台"}</p>
          <h1 className="serif mt-1 text-2xl font-semibold">{profile.name}的工作台</h1>
          <div className="mt-4 rounded-2xl bg-[var(--accent)] p-4 text-[var(--on-accent)]">
            <p className="text-xs opacity-80">本月结余（手动记账）</p>
            <p className="serif mt-1 text-4xl font-semibold">{money(income - expense)}</p>
            <p className="mt-2 text-sm opacity-90">收入 {money(income)} · 支出 {money(expense)}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-black/15 px-2.5 py-1">今日点呼：{rollcallToday ? "已填" : "未填"}</span>
              <span className="rounded-full bg-black/15 px-2.5 py-1">设施开放中：{openFacilities.length} 处</span>
              <span className="rounded-full bg-black/15 px-2.5 py-1">下次复诊：{nextVisit ?? "未安排"}</span>
            </div>
          </div>
        </header>

        <nav aria-label="模块切换" className="sticky top-0 z-10 -mx-4 mt-4 bg-[var(--bg)]/95 px-4 py-2 backdrop-blur">
          <div className="flex flex-wrap gap-2 pb-1">
            {TABS.map((t) => (
              <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => { setTab(t.key); setEditing(null); }}
                className={`min-w-[30%] flex-1 rounded-2xl px-3 py-2 text-left ${tab === t.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] bg-[var(--surface)]"}`}>
                <span className="block text-sm font-semibold">{t.label}</span>
                <span className="block text-[11px] opacity-75">{t.sub}</span>
              </button>
            ))}
          </div>
        </nav>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input aria-label="搜索当前模块" className={`${inputCls} min-w-40 flex-1`} placeholder="搜索名称 / 分类 / 备注" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button type="button" className={ghostCls} onClick={() => setEditProfile(true)}>编辑资料</button>
          {hasExample
            ? <button type="button" className={ghostCls} disabled={clearEx.isPending} onClick={() => clearEx.mutate()}>清空示例</button>
            : <button type="button" className={ghostCls} disabled={seed.isPending} onClick={() => seed.mutate()}>载入示例</button>}
        </div>
        {notice && <p role="status" className="mt-2 text-sm text-[var(--green)]">{notice}</p>}

        {editing && (
          <form onSubmit={submitForm} className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <h2 className="serif text-lg font-semibold">{editing.id ? "编辑" : "新增"}{FORMS[`${editing.module}:${editing.kind}`]?.label}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(FORMS[`${editing.module}:${editing.kind}`]?.fields ?? []).map((f) => (
                <label key={f.key} className={`block text-sm ${f.type === "textarea" ? "sm:col-span-2" : ""}`}>
                  <span className="mb-1 block text-[var(--dim)]">{f.label}</span>
                  {f.type === "select" ? (
                    <select aria-label={f.label} className={inputCls} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                      {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea aria-label={f.label} className={inputCls} rows={3} placeholder={f.placeholder} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                  ) : (
                    <input aria-label={f.label} className={inputCls} type={f.type ?? "text"} inputMode={f.type === "number" ? "decimal" : undefined} step={f.type === "number" ? "any" : undefined} placeholder={f.placeholder} value={form[f.key] ?? ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                  )}
                </label>
              ))}
            </div>
            {formErr && <p role="alert" className="mt-2 text-sm text-[var(--red)]">{formErr}</p>}
            <div className="mt-4 flex gap-2">
              <button type="submit" className={btnCls} disabled={save.isPending}>{save.isPending ? "保存中…" : "保存"}</button>
              <button type="button" className={ghostCls} onClick={() => setEditing(null)}>取消</button>
            </div>
          </form>
        )}

        {tab === "finance" && <FinanceSection records={list} all={byModule("finance")} monthTxns={monthTxns} openForm={openForm} confirmDel={confirmDel} setConfirmDel={setConfirmDel} onDelete={(id) => del.mutate(id)} />}
        {tab === "freight" && <FreightSection records={list} all={byModule("freight")} openForm={openForm} confirmDel={confirmDel} setConfirmDel={setConfirmDel} onDelete={(id) => del.mutate(id)} />}
        {tab === "campus" && <CampusSection records={list} all={byModule("campus")} openForm={openForm} confirmDel={confirmDel} setConfirmDel={setConfirmDel} onDelete={(id) => del.mutate(id)} onImported={() => { setNotice("导入完成"); invalidate(); }} />}
        {tab === "visit" && <VisitSection records={list} openForm={openForm} confirmDel={confirmDel} setConfirmDel={setConfirmDel} onDelete={(id) => del.mutate(id)} />}
        {tab === "manual" && (
          <ManualSection records={list} profile={profile} visits={byModule("visit")} printMode={printMode} setPrintMode={setPrintMode}
            openForm={openForm} confirmDel={confirmDel} setConfirmDel={setConfirmDel} onDelete={(id) => del.mutate(id)} />
        )}
        <p className="mt-8 text-center text-xs text-[var(--dim)]">财务为手动记账，不连接银行、不保存卡号；医疗内容请以医生医嘱为准。</p>
      </main>
    </div>
  );
}

function ProfileForm({ initial, onDone, onCancel, seedExamples }: {
  initial: Data["profile"]; onDone: () => void; onCancel?: () => void; seedExamples: () => Promise<unknown>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [role, setRole] = useState(initial?.role ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [withExamples, setWithExamples] = useState(!initial);
  const [err, setErr] = useState("");
  const save = useMutation({
    mutationFn: async () => { await api.saveProfile({ name: name.trim(), role, city, note: initial?.note ?? "" }); if (withExamples && !initial) await seedExamples(); },
    onSuccess: onDone, onError: () => setErr("保存失败，请重试"),
  });
  return (
    <main className="mx-auto max-w-xl px-4 pb-16 pt-10 text-[var(--text)]">
      <p className="text-sm text-[var(--gold)]">行业工作台合集</p>
      <h1 className="serif mt-2 text-3xl font-semibold leading-snug">财务、货运、校园、就医，一本手册管好。</h1>
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">先填你的称呼与身份，五个模块随即开通。财务只做手动记账，不连接银行、不保存卡号；示例数据可随时一键清空。</p>
      <form className="mt-6 grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) { setErr("请填写称呼"); return; } save.mutate(); }}>
        <label className="block text-sm"><span className="mb-1 block text-[var(--dim)]">称呼 *</span>
          <input {...FIELDS.saveProfile.name} aria-label="称呼" className={inputCls} placeholder="如：小王" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="block text-sm"><span className="mb-1 block text-[var(--dim)]">身份 / 职业</span>
          <input {...FIELDS.saveProfile.role} aria-label="身份或职业" className={inputCls} placeholder="如：轻型货运司机 / 学生家长" value={role} onChange={(e) => setRole(e.target.value)} /></label>
        <label className="block text-sm"><span className="mb-1 block text-[var(--dim)]">所在城市</span>
          <input {...FIELDS.saveProfile.city} aria-label="所在城市" className={inputCls} placeholder="如：杭州" value={city} onChange={(e) => setCity(e.target.value)} /></label>
        {!initial && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" style={{width:20,height:20,flex:"none"}} checked={withExamples} onChange={(e) => setWithExamples(e.target.checked)} />
            载入示例数据看看每个模块长什么样（可清空）
          </label>
        )}
        {err && <p role="alert" className="text-sm text-[var(--red)]">{err}</p>}
        <div className="flex gap-2">
          <button type="submit" className={btnCls} disabled={save.isPending}>{save.isPending ? "保存中…" : initial ? "保存资料" : "开始使用"}</button>
          {onCancel && <button type="button" className={ghostCls} onClick={onCancel}>返回</button>}
        </div>
      </form>
      <ul className="mt-8 grid gap-2 text-sm text-[var(--dim)]">
        {TABS.map((t) => <li key={t.key} className="flex justify-between rounded-xl bg-[var(--surface)] px-4 py-3"><span className="font-medium text-[var(--text)]">{t.label}</span><span>{t.sub}</span></li>)}
      </ul>
    </main>
  );
}

type SectionProps = {
  records: Rec[]; openForm: (m: ModuleKey, k: string, r?: Rec) => void;
  confirmDel: number | null; setConfirmDel: (id: number | null) => void; onDelete: (id: number) => void;
};

function RecordCard({ r, sub, amountText, amountTone, ...p }: SectionProps & { r: Rec; sub: string; amountText?: string; amountTone?: string }) {
  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{r.title}{r.isExample === 1 && <span className="ml-2 rounded-full bg-[var(--surface2)] px-2 py-0.5 text-[11px] text-[var(--dim)]">示例</span>}</h3>
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[var(--dim)]">{sub}</p>
          {r.notes && <p className="mt-1 text-sm text-[var(--dim)]">{r.notes}</p>}
        </div>
        {amountText && <p className={`serif shrink-0 text-lg font-semibold ${amountTone ?? ""}`}>{amountText}</p>}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className={ghostCls} aria-label={`编辑${r.title}`} onClick={() => p.openForm(r.module, r.kind, r)}>编辑</button>
        {p.confirmDel === r.id ? (
          <>
            <button type="button" className="rounded-full bg-[var(--red)] px-3 py-1.5 text-sm text-white" aria-label={`确认删除${r.title}`} onClick={() => p.onDelete(r.id)}>确认删除</button>
            <button type="button" className={ghostCls} onClick={() => p.setConfirmDel(null)}>取消</button>
          </>
        ) : (
          <button type="button" className={ghostCls} aria-label={`删除${r.title}`} onClick={() => p.setConfirmDel(r.id)}>删除</button>
        )}
      </div>
    </article>
  );
}

function SectionHead({ title, actions }: { title: string; actions: { label: string; onClick: () => void }[] }) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
      <h2 className="serif text-lg font-semibold">{title}</h2>
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => <button key={a.label} type="button" className={btnCls} onClick={a.onClick}>{a.label}</button>)}
      </div>
    </div>
  );
}
const emptyCls = "mt-3 rounded-2xl border border-dashed border-[var(--border)] p-5 text-center text-sm text-[var(--dim)]";

function FinanceSection(p: SectionProps & { all: Rec[]; monthTxns: Rec[] }) {
  const accounts = p.records.filter((r) => r.kind === "account");
  const txns = [...p.records.filter((r) => r.kind === "txn")].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const byCat = new Map<string, number>();
  for (const t of p.monthTxns.filter((r) => r.status === "支出")) byCat.set(t.category || "其他", (byCat.get(t.category || "其他") ?? 0) + (t.amount ?? 0));
  const maxCat = Math.max(1, ...byCat.values());
  const day = new Date().getDate();
  return (
    <section>
      <SectionHead title="账户与信用卡" actions={[{ label: "+ 账户", onClick: () => p.openForm("finance", "account") }, { label: "+ 记一笔", onClick: () => p.openForm("finance", "txn") }]} />
      <p className="mt-1 text-xs text-[var(--dim)]">只记昵称、账单日与还款日，不连接银行、不保存卡号。</p>
      {accounts.length === 0 ? <p className={emptyCls}>还没有账户，点「+ 账户」添加银行卡或信用卡昵称。</p> : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {accounts.map((r) => {
            const d = detail(r);
            const bal = p.all.filter((t) => t.kind === "txn" && detail(t).account === r.title)
              .reduce((s, t) => s + (t.status === "收入" ? (t.amount ?? 0) : -(t.amount ?? 0)), 0);
            const repay = Number(d.repayDay || 0);
            return <RecordCard key={r.id} {...p} r={r} amountText={money(bal)} amountTone={bal < 0 ? "text-[var(--red)]" : "text-[var(--green)]"}
              sub={[`${r.category}${d.org ? ` · ${d.org}` : ""}`, d.billingDay ? `账单日 ${d.billingDay} 日 · 还款日 ${d.repayDay || "—"} 日${repay && repay >= day ? `（本月还有 ${repay - day} 天）` : ""}` : "", d.limit ? `额度 ${money(Number(d.limit))}` : ""].filter(Boolean).join("\n")} />;
          })}
        </div>
      )}
      {byCat.size > 0 && (
        <div className="mt-5 rounded-2xl bg-[var(--surface)] p-4">
          <h3 className="text-sm font-semibold">本月支出分类</h3>
          <div className="mt-3 grid gap-2">
            {[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([cat, amt]) => (
              <div key={cat} className="flex items-center gap-2 text-sm">
                <span className="w-20 shrink-0 text-[var(--dim)]">{cat}</span>
                <span className="h-2.5 flex-1 rounded-full bg-[var(--surface2)]"><span className="block h-full rounded-full bg-[var(--gold)]" style={{ width: `${Math.round((amt / maxCat) * 100)}%` }} /></span>
                <span className="w-24 shrink-0 text-right">{money(amt)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <SectionHead title="收支流水" actions={[]} />
      {txns.length === 0 ? <p className={emptyCls}>暂无流水，点「+ 记一笔」开始手动记账。</p> : (
        <div className="mt-3 grid gap-3">
          {txns.map((r) => <RecordCard key={r.id} {...p} r={r}
            amountText={`${r.status === "收入" ? "+" : "-"}${money(r.amount ?? 0)}`}
            amountTone={r.status === "收入" ? "text-[var(--green)]" : "text-[var(--red)]"}
            sub={`${r.date} · ${r.category}${detail(r).account ? ` · ${detail(r).account}` : ""}`} />)}
        </div>
      )}
    </section>
  );
}

function FreightSection(p: SectionProps & { all: Rec[] }) {
  const month = today().slice(0, 7);
  const rev = p.all.filter((r) => r.kind === "revenue" && r.date.startsWith(month));
  const exp = p.all.filter((r) => r.kind === "expense" && r.date.startsWith(month));
  const revSum = rev.reduce((s, r) => s + (r.amount ?? 0), 0);
  const expSum = exp.reduce((s, r) => s + (r.amount ?? 0), 0);
  const pending = p.all.filter((r) => r.kind === "expense" && r.status === "待开票").length;
  const groups: { kind: string; title: string; add: string }[] = [
    { kind: "rollcall", title: "点呼日报", add: "+ 点呼" },
    { kind: "revenue", title: "营业额", add: "+ 营业额" },
    { kind: "expense", title: "经费账单", add: "+ 经费" },
  ];
  return (
    <section>
      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        {[["本月营业额", money(revSum)], ["本月经费", money(expSum)], ["待开票", `${pending} 笔`]].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-[var(--surface)] p-3"><p className="text-xs text-[var(--dim)]">{k}</p><p className="serif mt-1 text-base font-semibold sm:text-lg">{v}</p></div>
        ))}
      </div>
      {groups.map((g) => {
        const rows = [...p.records.filter((r) => r.kind === g.kind)].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
        return (
          <div key={g.kind}>
            <SectionHead title={g.title} actions={[{ label: g.add, onClick: () => p.openForm("freight", g.kind) }]} />
            {rows.length === 0 ? <p className={emptyCls}>暂无{g.title}记录。</p> : (
              <div className="mt-3 grid gap-3">
                {rows.map((r) => {
                  const d = detail(r);
                  const sub = g.kind === "rollcall"
                    ? `${r.date} · ${r.category} · ${r.status}\n酒精 ${d.alcohol || "—"} · 睡眠 ${d.sleep || "—"} 小时 · 健康 ${d.health || "—"}\n车辆：${d.vehicle || "—"}${d.odometer ? ` · 里程表 ${d.odometer} km` : ""}`
                    : g.kind === "revenue"
                      ? `${r.date} · ${r.category} · ${r.status}${d.client ? ` · ${d.client}` : ""}${d.km ? ` · ${d.km} km` : ""}${d.trips ? ` · ${d.trips} 趟` : ""}`
                      : `${r.date} · ${r.category} · ${r.status}${d.invoice ? ` · 发票 ${d.invoice}` : ""}`;
                  return <RecordCard key={r.id} {...p} r={r} sub={sub}
                    amountText={r.amount != null ? money(r.amount) : undefined}
                    amountTone={g.kind === "expense" ? "text-[var(--red)]" : "text-[var(--green)]"} />;
                })}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

function CampusSection(p: SectionProps & { all: Rec[]; onImported: () => void }) {
  const [mode, setMode] = useState<"facility" | "timetable">("facility");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const importMut = useMutation({
    mutationFn: (items: Parameters<typeof api.importRecords>[0]["items"]) => api.importRecords({ items }),
    onSuccess: (r) => { setMsg(`已导入 ${r.count} 条`); setText(""); p.onImported(); },
    onError: () => setMsg("导入失败，请检查格式"),
  });
  const nowHM = new Date().toTimeString().slice(0, 5);
  const facilities = p.records.filter((r) => r.kind === "facility");
  const times = [...p.records.filter((r) => r.kind === "timetable")].sort((a, b) => (detail(a).time ?? "").localeCompare(detail(b).time ?? ""));
  const next = times.find((r) => (detail(r).time ?? "") >= nowHM);

  function doImport() {
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) { setMsg("请先粘贴要导入的内容"); return; }
    const items = lines.map((line) => {
      const parts = line.split(/[,，\t]/).map((s) => s.trim());
      if (mode === "facility") {
        const [title = "", open = "", close = "", place = ""] = parts;
        return { module: "campus" as const, kind: "facility", title, date: "", amount: null, category: "其他", status: "", detail: JSON.stringify({ open, close, place, days: "" }), notes: "" };
      }
      const [lineName = "", station = "", time = "", dir = ""] = parts;
      return { module: "campus" as const, kind: "timetable", title: station, date: "", amount: null, category: "公交", status: dir, detail: JSON.stringify({ line: lineName, time }), notes: "" };
    }).filter((i) => i.title);
    if (!items.length) { setMsg("没有可导入的行，请按示例格式填写"); return; }
    importMut.mutate(items);
  }

  return (
    <section>
      <SectionHead title="设施开放" actions={[{ label: "+ 设施", onClick: () => p.openForm("campus", "facility") }, { label: "+ 时刻", onClick: () => p.openForm("campus", "timetable") }]} />
      {next && <p className="mt-2 rounded-xl bg-[var(--surface2)] px-3 py-2 text-sm">下一班：{detail(next).line} · {next.title} · {detail(next).time} {next.status}</p>}
      {facilities.length === 0 ? <p className={emptyCls}>暂无设施，可手动添加或在下方批量导入。</p> : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {facilities.map((r) => {
            const d = detail(r);
            const open = d.open && d.close && d.open <= nowHM && nowHM <= d.close;
            return <RecordCard key={r.id} {...p} r={r} amountText={d.open ? (open ? "开放中" : "已关闭") : undefined} amountTone={open ? "text-[var(--green)]" : "text-[var(--dim)]"}
              sub={`${r.category} · ${d.open || "—"}–${d.close || "—"}${d.days ? ` · ${d.days}` : ""}${d.place ? `\n${d.place}` : ""}`} />;
          })}
        </div>
      )}
      <SectionHead title="车站时刻" actions={[]} />
      {times.length === 0 ? <p className={emptyCls}>暂无时刻表，可手动添加或批量导入。</p> : (
        <div className="mt-3 grid gap-3">
          {times.map((r) => {
            const d = detail(r);
            const passed = (d.time ?? "") < nowHM;
            return <RecordCard key={r.id} {...p} r={r} amountText={d.time || "—"} amountTone={passed ? "text-[var(--dim)]" : "text-[var(--accent)]"}
              sub={`${d.line || ""} · ${r.category}${r.status ? ` · ${r.status}` : ""}${passed ? " · 今日已过" : ""}`} />;
          })}
        </div>
      )}
      <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="serif text-base font-semibold">批量导入</h3>
        <div className="mt-2 flex gap-2" role="group" aria-label="导入类型">
          <button type="button" aria-pressed={mode === "facility"} className={mode === "facility" ? btnCls : ghostCls} onClick={() => setMode("facility")}>设施</button>
          <button type="button" aria-pressed={mode === "timetable"} className={mode === "timetable" ? btnCls : ghostCls} onClick={() => setMode("timetable")}>车站时刻</button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
          {mode === "facility" ? "每行一条：名称,开放,关闭,地点　例：图书馆,08:00,22:00,主楼东侧" : "每行一条：线路,车站,时刻,方向　例：1路,校门口站,07:40,进城方向"}
        </p>
        <textarea aria-label="导入内容" className={`${inputCls} mt-2`} rows={4} value={text} onChange={(e) => setText(e.target.value)}
          placeholder={mode === "facility" ? "图书馆,08:00,22:00,主楼东侧\n体育馆,09:00,21:00,西区" : "1路,校门口站,07:40,进城方向\n1路,校门口站,08:10,进城方向"} />
        {msg && <p role="status" className="mt-2 text-sm text-[var(--dim)]">{msg}</p>}
        <button type="button" className={`${btnCls} mt-3`} disabled={importMut.isPending} onClick={doImport}>{importMut.isPending ? "导入中…" : "导入"}</button>
      </div>
    </section>
  );
}

function VisitSection(p: SectionProps) {
  const rows = [...p.records].sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  return (
    <section>
      <SectionHead title="就医诊察记录" actions={[{ label: "+ 就医记录", onClick: () => p.openForm("visit", "visit") }]} />
      {rows.length === 0 ? <p className={emptyCls}>暂无就医记录，点上方按钮添加第一次诊察。</p> : (
        <div className="mt-3 grid gap-3">
          {rows.map((r) => {
            const d = detail(r);
            const sub = [
              `${r.date} · ${r.category || "—"}${d.doctor ? ` · ${d.doctor}` : ""} · ${r.status}`,
              d.symptoms ? `症状：${d.symptoms}` : "", d.diagnosis ? `诊断：${d.diagnosis}` : "",
              d.prescription ? `处方/医嘱：${d.prescription}` : "", d.next ? `复诊：${d.next}` : "",
            ].filter(Boolean).join("\n");
            return <RecordCard key={r.id} {...p} r={r} sub={sub} amountText={r.amount != null ? money(r.amount) : undefined} />;
          })}
        </div>
      )}
    </section>
  );
}

function ManualSection(p: SectionProps & { profile: NonNullable<Data["profile"]>; visits: Rec[]; printMode: boolean; setPrintMode: (v: boolean) => void }) {
  const cats = [...new Set(p.records.map((r) => r.category || "其他"))];
  if (p.printMode) {
    return (
      <section className="mt-5">
        <div className="flex gap-2">
          <button type="button" className={ghostCls} onClick={() => p.setPrintMode(false)}>返回手册</button>
          <span className="self-center text-xs text-[var(--dim)]">用浏览器/系统菜单打印或另存为 PDF</span>
        </div>
        <div id="print-sheet" className="mt-3 rounded-2xl bg-white p-6 text-black shadow-sm">
          <h2 className="serif text-2xl font-semibold">医疗手册</h2>
          <p className="mt-1 text-sm text-neutral-600">{p.profile.name}{p.profile.city ? ` · ${p.profile.city}` : ""} · 打印日期 {today()}</p>
          {cats.length === 0 ? <p className="mt-4 text-sm">暂无条目。</p> : cats.map((cat) => (
            <div key={cat} className="mt-5">
              <h3 className="border-b border-neutral-300 pb-1 font-semibold">{cat}</h3>
              {p.records.filter((r) => (r.category || "其他") === cat).map((r) => (
                <div key={r.id} className="mt-2 text-sm leading-relaxed">
                  <p className="font-medium">{r.title}</p>
                  <p className="whitespace-pre-line">{detail(r).content || r.notes || "—"}</p>
                </div>
              ))}
            </div>
          ))}
          {p.visits.length > 0 && (
            <div className="mt-6">
              <h3 className="border-b border-neutral-300 pb-1 font-semibold">近期就医</h3>
              {[...p.visits].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map((r) => (
                <p key={r.id} className="mt-2 text-sm">{r.date} · {r.title} · {r.category}{detail(r).diagnosis ? ` · ${detail(r).diagnosis}` : ""}{detail(r).next ? ` · 复诊 ${detail(r).next}` : ""}</p>
              ))}
            </div>
          )}
          <p className="mt-6 text-xs text-neutral-500">本手册为个人记录整理，不能替代医生诊断与医嘱。</p>
        </div>
      </section>
    );
  }
  return (
    <section>
      <SectionHead title="医疗手册条目" actions={[{ label: "+ 条目", onClick: () => p.openForm("manual", "entry") }, { label: "打印版预览", onClick: () => p.setPrintMode(true) }]} />
      <p className="mt-1 text-xs text-[var(--dim)]">过敏、用药、慢病、疫苗与急救联系人集中记在这里，就医时打开打印版给医生看。</p>
      {p.records.length === 0 ? <p className={emptyCls}>暂无条目，先添加过敏史或紧急联系人。</p> : cats.map((cat) => (
        <div key={cat}>
          <h3 className="mt-5 text-sm font-semibold text-[var(--gold)]">{cat}</h3>
          <div className="mt-2 grid gap-3">
            {p.records.filter((r) => (r.category || "其他") === cat).map((r) => (
              <RecordCard key={r.id} {...p} r={r} sub={detail(r).content || "—"} />
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
