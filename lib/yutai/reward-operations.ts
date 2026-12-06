type Operation = {
  event_id: string | null;
  operation_id: string | null;
  kind: string;
  business_date_jst: string;
  reward_title: string | null;
  stock_code: string | null;
  year_month: string | null;
  native_unit: string | null;
  benefit_kind: string | null;
  native_delta: string | null;
  actual_usage_value_yen: string | null;
  sale_proceeds_yen: string | null;
  fee_yen: string | null;
  reversed_by_operation_id: string | null;
};

export type RewardOperationsPage = { items: Operation[]; nextBefore: string | null };

const cursorPattern = /^[eo]:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const decimalPattern = /^-?\d+(?:\.\d+)?$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const dayMilliseconds = 86_400_000;

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("INVALID_YUTAI_OPERATIONS");
  }
  return value as Record<string, unknown>;
}

function string(value: unknown, pattern?: RegExp): string {
  if (typeof value !== "string" || !value || (pattern && !pattern.test(value))) {
    throw new Error("INVALID_YUTAI_OPERATIONS");
  }
  return value;
}

function nullable(value: unknown, pattern?: RegExp) {
  return value === null ? null : string(value, pattern);
}

export function parseRewardOperations(value: unknown): RewardOperationsPage {
  const raw = object(value);
  if (raw.outcome !== "found" || !Array.isArray(raw.items)
      || raw.coverage !== "recorded_ledger_events_and_entitlement_usage") {
    throw new Error("INVALID_YUTAI_OPERATIONS");
  }
  return {
    nextBefore: nullable(raw.next_before, cursorPattern),
    items: raw.items.map((entry: unknown) => {
      const row = object(entry);
      const event_id = nullable(row.event_id);
      const operation_id = nullable(row.operation_id);
      if (!event_id && !operation_id) throw new Error("INVALID_YUTAI_OPERATIONS");
      return {
        event_id, operation_id,
        kind: string(row.kind),
        business_date_jst: string(row.business_date_jst, datePattern),
        reward_title: nullable(row.reward_title),
        stock_code: nullable(row.stock_code),
        year_month: nullable(row.year_month),
        native_unit: nullable(row.native_unit),
        benefit_kind: nullable(row.benefit_kind ?? null),
        native_delta: nullable(row.native_delta, decimalPattern),
        actual_usage_value_yen: nullable(row.actual_usage_value_yen, decimalPattern),
        sale_proceeds_yen: nullable(row.sale_proceeds_yen, decimalPattern),
        fee_yen: nullable(row.fee_yen, decimalPattern),
        reversed_by_operation_id: nullable(row.reversed_by_operation_id),
      };
    }),
  };
}

export function recentRewardOperationsRange(now = new Date()) {
  const todayInJapan = now.getTime() + 9 * 3_600_000;
  const date = (time: number) => new Date(time).toISOString().slice(0, 10);
  return { start: date(todayInJapan - 364 * dayMilliseconds), end: date(todayInJapan) };
}

export function formatRewardAmount(value: string, unit: string | null, signed = false, benefitKind: string | null = null) {
  const negative = value.startsWith("-");
  const [whole, fraction] = (negative ? value.slice(1) : value).split(".");
  const decimals = fraction?.replace(/0+$/, "");
  const digits = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (decimals ? `.${decimals}` : "");
  const sign = negative ? "−" : signed && /[1-9]/.test(value) ? "+" : "";
  const suffix = unit === "yen" ? "円" : unit === "count" ? (benefitKind === "voucher" ? "枚" : "個")
    : unit === "point" ? " pt" : unit ? ` ${unit}` : "";
  return sign + digits + suffix;
}
