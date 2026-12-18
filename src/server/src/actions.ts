import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const moduleEnum = z.enum(["finance", "freight", "campus", "visit", "manual"]);
const recordInput = z.object({
  id: z.number().int().positive().optional(),
  module: moduleEnum,
  kind: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1, "请填写名称").max(120),
  date: z.string().max(20).default(""),
  amount: z.number().min(-100000000).max(100000000).nullable().default(null),
  category: z.string().max(60).default(""),
  status: z.string().max(60).default(""),
  detail: z.string().max(4000).default("{}"),
  notes: z.string().max(2000).default(""),
});
const recordOut = z.object({
  id: z.number(), module: moduleEnum, kind: z.string(), title: z.string(),
  date: z.string(), amount: z.number().nullable(), category: z.string(),
  status: z.string(), detail: z.string(), notes: z.string(), isExample: z.number(),
});
const ok = z.object({ ok: z.literal(true), id: z.number() });

const EXAMPLES: z.infer<typeof recordInput>[] = [
  { module: "finance", kind: "account", title: "示例·工资卡", date: "", amount: null, category: "银行卡", status: "", detail: JSON.stringify({ org: "示例银行", billingDay: "", repayDay: "", limit: "" }), notes: "示例账户，可一键清空" },
  { module: "finance", kind: "account", title: "示例·日常信用卡", date: "", amount: null, category: "信用卡", status: "", detail: JSON.stringify({ org: "示例银行", billingDay: "5", repayDay: "25", limit: "20000" }), notes: "只记昵称与账单日，不存卡号" },
  { module: "finance", kind: "txn", title: "示例·工资入账", date: new Date().toISOString().slice(0, 8) + "10", amount: 6800, category: "工资", status: "收入", detail: JSON.stringify({ account: "示例·工资卡" }), notes: "" },
  { module: "finance", kind: "txn", title: "示例·超市采购", date: new Date().toISOString().slice(0, 10), amount: 186.5, category: "餐饮日用", status: "支出", detail: JSON.stringify({ account: "示例·日常信用卡" }), notes: "" },
  { module: "freight", kind: "rollcall", title: "示例·出车前点呼", date: new Date().toISOString().slice(0, 10), amount: null, category: "出车前", status: "正常", detail: JSON.stringify({ alcohol: "0.00", sleep: "7.5", health: "良好", vehicle: "轮胎/灯光/油液已查", odometer: "128430" }), notes: "" },
  { module: "freight", kind: "revenue", title: "示例·城配线路 A", date: new Date().toISOString().slice(0, 10), amount: 920, category: "配送", status: "已结算", detail: JSON.stringify({ km: "86", trips: "3", client: "示例客户" }), notes: "" },
  { module: "freight", kind: "expense", title: "示例·加油", date: new Date().toISOString().slice(0, 10), amount: 260, category: "燃油", status: "待开票", detail: JSON.stringify({ invoice: "" }), notes: "" },
  { module: "campus", kind: "facility", title: "示例·图书馆", date: "", amount: null, category: "学习", status: "", detail: JSON.stringify({ open: "08:00", close: "22:00", place: "主楼东侧", days: "周一至周日" }), notes: "" },
  { module: "campus", kind: "facility", title: "示例·食堂一楼", date: "", amount: null, category: "餐饮", status: "", detail: JSON.stringify({ open: "06:30", close: "20:30", place: "生活区", days: "周一至周日" }), notes: "" },
  { module: "campus", kind: "timetable", title: "示例·校门口站", date: "", amount: null, category: "公交", status: "进城方向", detail: JSON.stringify({ line: "示例1路", time: "07:40" }), notes: "" },
  { module: "visit", kind: "visit", title: "示例·市立医院", date: new Date().toISOString().slice(0, 10), amount: 135, category: "内科", status: "已完成", detail: JSON.stringify({ doctor: "示例医生", symptoms: "咳嗽三天", diagnosis: "上呼吸道感染", prescription: "按医嘱服药，多饮水", next: "" }), notes: "" },
  { module: "manual", kind: "entry", title: "示例·过敏史", date: "", amount: null, category: "过敏", status: "", detail: JSON.stringify({ content: "青霉素过敏（示例，请改成自己的真实情况）" }), notes: "" },
  { module: "manual", kind: "entry", title: "示例·紧急联系人", date: "", amount: null, category: "急救", status: "", detail: JSON.stringify({ content: "家人电话写在这里（示例）" }), notes: "" },
];

export const Actions = {
  listAll: defineAction({
    description: "读取个人资料与全部五模块记录。",
    request: z.object({}),
    response: z.object({
      profile: z.object({ name: z.string(), role: z.string(), city: z.string(), note: z.string() }).nullable(),
      records: z.array(recordOut),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      const rows = await db.select().from(schema.records).orderBy(asc(schema.records.id));
      return {
        profile: p ? { name: p.name, role: p.role, city: p.city, note: p.note } : null,
        records: rows.map((r) => ({ id: r.id, module: r.module, kind: r.kind, title: r.title, date: r.date, amount: r.amount, category: r.category, status: r.status, detail: r.detail, notes: r.notes, isExample: r.isExample })),
      };
    },
  }),
  saveProfile: defineAction({
    description: "保存首次自填的个人资料（昵称、身份、城市）。",
    request: z.object({ name: z.string().trim().min(1, "请填写称呼").max(40), role: z.string().max(60).default(""), city: z.string().max(40).default(""), note: z.string().max(200).default("") }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.profile).where(eq(schema.profile.id, 1));
      if (existing) await db.update(schema.profile).set(args).where(eq(schema.profile.id, 1));
      else await db.insert(schema.profile).values({ id: 1, ...args });
      ctx.invalidateQueries();
      return { ok: true, id: 1 };
    },
  }),
  saveRecord: defineAction({
    description: "新增或编辑一条记录（财务/货运/校园/就医/手册通用）。",
    request: recordInput,
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      let savedId = id ?? 0;
      if (id) {
        await db.update(schema.records).set({ ...values, isExample: 0 }).where(eq(schema.records.id, id));
      } else {
        const [row] = await db.insert(schema.records).values(values).returning();
        if (!row) throw new Error("保存失败，请重试");
        savedId = row.id;
      }
      ctx.invalidateQueries();
      return { ok: true, id: savedId };
    },
  }),
  deleteRecord: defineAction({
    description: "删除一条记录。",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.records).where(eq(schema.records.id, args.id));
      ctx.invalidateQueries();
      return { ok: true, id: args.id };
    },
  }),
  importRecords: defineAction({
    description: "批量导入校园设施或车站时刻记录。",
    request: z.object({ items: z.array(recordInput.omit({ id: true })).min(1).max(200) }),
    response: z.object({ ok: z.literal(true), count: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.insert(schema.records).values(args.items);
      ctx.invalidateQueries();
      return { ok: true as const, count: args.items.length };
    },
  }),
  seedExamples: defineAction({
    description: "载入带示例标记的演示记录，可一键清空。",
    request: z.object({}),
    response: z.object({ ok: z.literal(true), count: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.records).where(eq(schema.records.isExample, 1));
      if (existing.length) return { ok: true as const, count: 0 };
      await db.insert(schema.records).values(EXAMPLES.map((e) => ({ ...e, isExample: 1 })));
      ctx.invalidateQueries();
      return { ok: true as const, count: EXAMPLES.length };
    },
  }),
  clearExamples: defineAction({
    description: "清空全部示例记录，不影响自己录入的数据。",
    request: z.object({}),
    response: ok,
    async handler(ctx): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.records).where(eq(schema.records.isExample, 1));
      ctx.invalidateQueries();
      return { ok: true, id: 0 };
    },
  }),
} satisfies ActionsModule;
