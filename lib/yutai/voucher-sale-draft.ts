export type VoucherSale = {
  request_id: string;
  reward_id: string;
  expected_reward_revision: number;
  expected_account_revision: number;
  quantity: number;
  proceeds_yen: number;
  fee_yen?: number;
  buyer: string;
  occurred_on: string;
};

export type VoucherSalePreview = { sale: VoucherSale; confirmation: string; remaining?: number };

function draftKey(owner: string, lot: string) {
  return `stock-notes:yutai-sale:v1:${owner}:${lot}`;
}

export function readPendingVoucherSale(storage: Pick<Storage, "getItem">, owner: string, lot: string) {
  try {
    const raw = storage.getItem(draftKey(owner, lot));
    if (!raw) return null;
    const draft: Partial<VoucherSalePreview> | null = JSON.parse(raw);
    if (!draft || !draft.sale || draft.sale.reward_id !== lot || typeof draft.sale.request_id !== "string"
      || typeof draft.confirmation !== "string" || !draft.confirmation || draft.confirmation.length > 4096) return null;
    return { sale: draft.sale, confirmation: draft.confirmation, remaining: draft.remaining };
  } catch {
    return null;
  }
}

export function keepPendingVoucherSale(storage: Pick<Storage, "setItem">, owner: string, draft: VoucherSalePreview) {
  storage.setItem(draftKey(owner, draft.sale.reward_id), JSON.stringify(draft));
}

export function clearPendingVoucherSale(
  storage: Pick<Storage, "getItem" | "removeItem">, owner: string, sale: VoucherSale,
) {
  const current = readPendingVoucherSale(storage, owner, sale.reward_id);
  if (current?.sale.request_id === sale.request_id) storage.removeItem(draftKey(owner, sale.reward_id));
}
