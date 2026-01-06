"use client";

import { useMemo, useState } from "react";

type TradeRow = {
  price: string; // 콤마 포함 문자열
  qty: string; // 콤마 포함 문자열
};

type TabId = "profit" | "target";

const EMPTY_ROW: TradeRow = { price: "", qty: "" };

function parseNumber(value: string): number {
  if (!value) return 0;
  const cleaned = value.replace(/,/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatNumber(value: number, fractionDigits = 0): string {
  if (!Number.isFinite(value)) return "-";
  return value.toLocaleString("ko-KR", {
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  });
}

function formatInput(value: string): string {
  // 숫자와 소수점만 허용
  const cleaned = value.replace(/[^\d.]/g, "");
  if (!cleaned) return "";

  const [intPart, decPart] = cleaned.split(".");
  const intNum = Number(intPart);
  const intFormatted = Number.isFinite(intNum)
    ? intNum.toLocaleString("ko-KR")
    : "";

  if (decPart === undefined) return intFormatted;
  return `${intFormatted}.${decPart.slice(0, 4)}`;
}

function calcTradeSummary(rows: TradeRow[]) {
  let totalAmount = 0;
  let totalQty = 0;

  rows.forEach((row) => {
    const price = parseNumber(row.price);
    const qty = parseNumber(row.qty);
    if (price > 0 && qty > 0) {
      totalAmount += price * qty;
      totalQty += qty;
    }
  });

  const avgPrice = totalQty > 0 ? totalAmount / totalQty : 0;

  return { totalAmount, totalQty, avgPrice };
}

function getTickSize(price: number): number {
  if (!Number.isFinite(price) || price <= 0) return 1;
  if (price < 2000) return 1;
  if (price < 5000) return 5;
  if (price < 20000) return 10;
  if (price < 50000) return 50;
  if (price < 200000) return 100;
  if (price < 500000) return 500;
  return 1000;
}

function adjustToTick(price: number): { adjustedPrice: number; tickSize: number } {
  const tickSize = getTickSize(price);
  if (!Number.isFinite(price) || price <= 0) {
    return { adjustedPrice: 0, tickSize };
  }
  const adjustedPrice = Math.ceil(price / tickSize) * tickSize;
  return { adjustedPrice, tickSize };
}

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabId>("profit");

  // 분할 매수/매도 행
  const [buyRows, setBuyRows] = useState<TradeRow[]>([{ ...EMPTY_ROW }]);
  const [sellRows, setSellRows] = useState<TradeRow[]>([{ ...EMPTY_ROW }]);

  // 목표가 계산기 전용
  const [targetReturn, setTargetReturn] = useState<string>("10");

  // 수수료 / 세금 설정 (기본값: 매수 0.015%, 매도 0.015%, 매도세 0.20%)
  const [buyFeeRatePct, setBuyFeeRatePct] = useState<string>("0.015");
  const [sellFeeRatePct, setSellFeeRatePct] = useState<string>("0.015");
  const [sellTaxRatePct, setSellTaxRatePct] = useState<string>("0.2");

  const [settingsOpen, setSettingsOpen] = useState(false);

  const { totalAmount: buyTotal, totalQty: buyQty, avgPrice: buyAvg } =
    useMemo(() => calcTradeSummary(buyRows), [buyRows]);

  const { totalAmount: sellTotal, totalQty: sellQty, avgPrice: sellAvg } =
    useMemo(() => calcTradeSummary(sellRows), [sellRows]);

  // 설정된 수수료/세율 숫자 값
  const buyFeeRatePctNum = parseNumber(buyFeeRatePct);
  const sellFeeRatePctNum = parseNumber(sellFeeRatePct);
  const sellTaxRatePctNum = parseNumber(sellTaxRatePct);

  const buyFeeRate = buyFeeRatePctNum / 100;
  const sellFeeRate = sellFeeRatePctNum / 100;
  const sellTaxRate = sellTaxRatePctNum / 100;
  const totalSellCostRate = sellFeeRate + sellTaxRate;
  const totalSellCostPct = sellFeeRatePctNum + sellTaxRatePctNum;

  // 매수/매도 수수료 및 세금
  const buyFee = buyTotal * buyFeeRate;

  const sellFee = sellTotal * sellFeeRate;
  const sellTax = sellTotal * sellTaxRate;
  const netProceeds = sellTotal - sellFee - sellTax; // 실제 수령액
  const totalFees = buyFee + sellFee + sellTax;

  // 최종 손익 및 수익률 (투자 원금 = 순수 총 매수 금액)
  const realizedPnL = sellTotal - buyTotal - totalFees;
  const returnRate =
    buyTotal > 0 ? (realizedPnL / buyTotal) * 100 : Number.NaN;

  // 목표가 계산 로직
  const targetRateNumber = parseNumber(targetReturn);
  const targetNet =
    buyTotal > 0 ? buyTotal * (1 + targetRateNumber / 100) : 0;
  const requiredSellTotal =
    targetNet > 0 ? targetNet / (1 - totalSellCostRate) : 0;
  const requiredPricePerShare =
    buyQty > 0 ? requiredSellTotal / buyQty : Number.NaN;
  const expectedSellFee = requiredSellTotal * sellFeeRate;
  const expectedSellTax = requiredSellTotal * sellTaxRate;

  const { adjustedPrice: targetPriceTicked, tickSize: targetTickSize } =
    adjustToTick(requiredPricePerShare);

  const isProfit = realizedPnL > 0;
  const isLoss = realizedPnL < 0;

  const pnlColorClass = isProfit
    ? "text-red-500"
    : isLoss
    ? "text-blue-500"
    : "text-zinc-700";

  const resetAll = () => {
    setBuyRows([{ ...EMPTY_ROW }]);
    setSellRows([{ ...EMPTY_ROW }]);
    setTargetReturn("10");
    setBuyFeeRatePct("0.015");
    setSellFeeRatePct("0.015");
    setSellTaxRatePct("0.2");
  };

  const handleRowChange = (
    type: "buy" | "sell",
    index: number,
    field: keyof TradeRow,
    raw: string
  ) => {
    const formatted = formatInput(raw);
    const updater = type === "buy" ? setBuyRows : setSellRows;
    const prev = type === "buy" ? buyRows : sellRows;
    const next = prev.map((row, i) =>
      i === index ? { ...row, [field]: formatted } : row
    );
    updater(next);
  };

  const addRow = (type: "buy" | "sell") => {
    const updater = type === "buy" ? setBuyRows : setSellRows;
    const prev = type === "buy" ? buyRows : sellRows;
    updater([...prev, { ...EMPTY_ROW }]);
  };

  const removeRow = (type: "buy" | "sell", index: number) => {
    const updater = type === "buy" ? setBuyRows : setSellRows;
    const prev = type === "buy" ? buyRows : sellRows;
    if (prev.length === 1) {
      updater([{ ...EMPTY_ROW }]);
      return;
    }
    updater(prev.filter((_, i) => i !== index));
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-50">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-8 sm:px-6 lg:px-8">
        <header className="mb-9 flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-3xl">
              주식 수익률 계산기
            </h1>
            <p className="mt-2 text-base text-neutral-400 sm:text-sm">
              분할 매수·매도와 세금/수수료를 모두 반영한 정확한 손익 계산
            </p>
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center rounded-full border border-neutral-700 px-4 py-2 text-sm font-medium text-neutral-200 shadow-sm transition-colors hover:bg-neutral-800 sm:text-xs"
          >
            Reset
          </button>
        </header>

        {/* 탭 + 설정 버튼 */}
        <div className="mb-7 flex items-center justify-between gap-3">
          <div className="flex flex-1 gap-2 rounded-full bg-neutral-900/80 p-1.5 text-base sm:text-sm">
            <button
              type="button"
              onClick={() => setActiveTab("profit")}
              className={`flex-1 rounded-full px-4 py-2 font-medium transition ${
                activeTab === "profit"
                  ? "bg-neutral-100 text-neutral-900 shadow-sm"
                  : "text-neutral-400 hover:text-neutral-100"
              }`}
            >
              수익률 계산기
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("target")}
              className={`flex-1 rounded-full px-4 py-2 font-medium transition ${
                activeTab === "target"
                  ? "bg-neutral-100 text-neutral-900 shadow-sm"
                  : "text-neutral-400 hover:text-neutral-100"
              }`}
            >
              목표가 계산기
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-neutral-700 bg-neutral-950 px-3.5 py-2 text-sm font-medium text-neutral-200 shadow-sm transition hover:bg-neutral-900 sm:text-xs"
          >
            ⚙️ 설정
          </button>
        </div>

        {/* 카드 레이아웃 */}
        <main className="flex flex-1 flex-col gap-7 pb-6">
          {activeTab === "profit" ? (
            <>
              {/* 매수/매도 입력 카드 */}
              <section className="rounded-2xl border border-neutral-800 bg-neutral-950/70 p-6 shadow-sm sm:p-5">
                <h2 className="mb-5 text-base font-semibold text-neutral-200 sm:text-sm">
                  매수 / 매도 입력
                </h2>

                <div className="grid gap-7 md:grid-cols-2">
                  {/* 매수 */}
                  <div className="rounded-xl border border-neutral-800/80 bg-neutral-900/60 p-5 sm:p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-neutral-200 sm:text-xs">
                        분할 매수
                      </h3>
                      <button
                        type="button"
                        onClick={() => addRow("buy")}
                        className="text-xs font-medium text-neutral-300 hover:text-white sm:text-[11px]"
                      >
                        + 행 추가
                      </button>
                    </div>
                    <div className="space-y-3">
                      {buyRows.map((row, idx) => {
                        const price = parseNumber(row.price);
                        const qty = parseNumber(row.qty);
                        const sum = price * qty;
                        return (
                          <div
                            key={`buy-${idx}`}
                            className="rounded-lg bg-neutral-950/40 p-3 sm:flex sm:items-end sm:gap-2.5 sm:p-2"
                          >
                            <div className="mb-2 flex gap-2 sm:mb-0 sm:flex-1">
                              <div className="flex-1">
                                <label className="mb-1 block text-xs text-neutral-400 sm:text-[11px]">
                                  매수 단가
                                </label>
                                <input
                                  inputMode="decimal"
                                  className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-base text-neutral-50 outline-none ring-0 transition focus:border-neutral-500 sm:px-2 sm:py-1.5 sm:text-sm"
                                  placeholder="0"
                                  value={row.price}
                                  onChange={(e) =>
                                    handleRowChange(
                                      "buy",
                                      idx,
                                      "price",
                                      e.target.value
                                    )
                                  }
                                />
                              </div>
                              <div className="flex-1">
                                <label className="mb-1 block text-xs text-neutral-400 sm:text-[11px]">
                                  수량
                                </label>
                                <input
                                  inputMode="decimal"
                                  className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-base text-neutral-50 outline-none ring-0 transition focus:border-neutral-500 sm:px-2 sm:py-1.5 sm:text-sm"
                                  placeholder="0"
                                  value={row.qty}
                                  onChange={(e) =>
                                    handleRowChange(
                                      "buy",
                                      idx,
                                      "qty",
                                      e.target.value
                                    )
                                  }
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 sm:ml-2 sm:w-32 sm:flex-col sm:items-end sm:justify-end">
                              <div className="text-xs text-neutral-500 sm:text-[11px]">
                                {sum > 0 ? formatNumber(sum) : ""}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeRow("buy", idx)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-800 text-sm text-neutral-400 hover:border-neutral-600 hover:text-neutral-100 sm:h-7 sm:w-7 sm:text-xs"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 space-y-1 text-xs text-neutral-400 sm:text-[11px]">
                      <div className="flex justify-between">
                        <span>총 매수 체결액</span>
                        <span className="font-medium text-neutral-100">
                          {formatNumber(buyTotal)} 원
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>평균 매수 단가</span>
                        <span className="font-medium text-neutral-100">
                          {buyQty > 0 ? `${formatNumber(buyAvg)} 원` : "-"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 매도 */}
                  <div className="rounded-xl border border-neutral-800/80 bg-neutral-900/60 p-5 sm:p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-neutral-200 sm:text-xs">
                        분할 매도
                      </h3>
                      <button
                        type="button"
                        onClick={() => addRow("sell")}
                        className="text-xs font-medium text-neutral-300 hover:text-white sm:text-[11px]"
                      >
                        + 행 추가
                      </button>
                    </div>
                    <div className="space-y-3">
                      {sellRows.map((row, idx) => {
                        const price = parseNumber(row.price);
                        const qty = parseNumber(row.qty);
                        const sum = price * qty;
                        return (
                          <div
                            key={`sell-${idx}`}
                            className="rounded-lg bg-neutral-950/40 p-3 sm:flex sm:items-end sm:gap-2.5 sm:p-2"
                          >
                            <div className="mb-2 flex gap-2 sm:mb-0 sm:flex-1">
                              <div className="flex-1">
                                <label className="mb-1 block text-xs text-neutral-400 sm:text-[11px]">
                                  매도 단가
                                </label>
                                <input
                                  inputMode="decimal"
                                  className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-base text-neutral-50 outline-none ring-0 transition focus:border-neutral-500 sm:px-2 sm:py-1.5 sm:text-sm"
                                  placeholder="0"
                                  value={row.price}
                                  onChange={(e) =>
                                    handleRowChange(
                                      "sell",
                                      idx,
                                      "price",
                                      e.target.value
                                    )
                                  }
                                />
                              </div>
                              <div className="flex-1">
                                <label className="mb-1 block text-xs text-neutral-400 sm:text-[11px]">
                                  수량
                                </label>
                                <input
                                  inputMode="decimal"
                                  className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-base text-neutral-50 outline-none ring-0 transition focus:border-neutral-500 sm:px-2 sm:py-1.5 sm:text-sm"
                                  placeholder="0"
                                  value={row.qty}
                                  onChange={(e) =>
                                    handleRowChange(
                                      "sell",
                                      idx,
                                      "qty",
                                      e.target.value
                                    )
                                  }
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 sm:ml-2 sm:w-32 sm:flex-col sm:items-end sm:justify-end">
                              <div className="text-xs text-neutral-500 sm:text-[11px]">
                                {sum > 0 ? formatNumber(sum) : ""}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeRow("sell", idx)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-800 text-sm text-neutral-400 hover:border-neutral-600 hover:text-neutral-100 sm:h-7 sm:w-7 sm:text-xs"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 space-y-1 text-xs text-neutral-400 sm:text-[11px]">
                      <div className="flex justify-between">
                        <span>총 매도 체결액</span>
                        <span className="font-medium text-neutral-100">
                          {formatNumber(sellTotal)} 원
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>평균 매도 단가</span>
                        <span className="font-medium text-neutral-100">
                          {sellQty > 0 ? `${formatNumber(sellAvg)} 원` : "-"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 결과 카드 */}
              <section className="grid gap-4 md:grid-cols-3">
                <div className="rounded-2xl border border-neutral-800 bg-neutral-900/80 p-5 text-base shadow-md sm:bg-neutral-950/70 sm:p-4 sm:text-sm">
                  <h3 className="mb-2 text-sm font-semibold text-neutral-300 sm:text-xs">
                    총 매매 비용
                  </h3>
                  <p className="text-3xl font-black sm:text-2xl">
                    {formatNumber(totalFees)}{" "}
                    <span className="text-sm font-normal text-neutral-400">
                      원
                    </span>
                  </p>
                  <div className="mt-3 space-y-1 text-xs text-neutral-400 sm:text-[11px]">
                    <div className="flex justify-between">
                      <span>
                        매수 수수료 (
                        {buyFeeRatePctNum
                          .toFixed(3)
                          .replace(/0+$/, "")
                          .replace(/\.$/, "")}
                        %)
                      </span>
                      <span>{formatNumber(buyFee)} 원</span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        매도 수수료 (
                        {sellFeeRatePctNum
                          .toFixed(3)
                          .replace(/0+$/, "")
                          .replace(/\.$/, "")}
                        %)
                      </span>
                      <span>{formatNumber(sellFee)} 원</span>
                    </div>
                    <div className="flex justify-between">
                      <span>
                        증권거래세 (
                        {sellTaxRatePctNum
                          .toFixed(3)
                          .replace(/0+$/, "")
                          .replace(/\.$/, "")}
                        %)
                      </span>
                      <span>{formatNumber(sellTax)} 원</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-neutral-800 bg-neutral-900/80 p-5 text-base shadow-md sm:bg-neutral-950/70 sm:p-4 sm:text-sm">
                  <h3 className="mb-2 text-sm font-semibold text-neutral-300 sm:text-xs">
                    최종 실현 손익
                  </h3>
                  <p className={`text-3xl font-black sm:text-2xl ${pnlColorClass}`}>
                    {realizedPnL === 0
                      ? "0"
                      : realizedPnL > 0
                      ? `+${formatNumber(realizedPnL)}`
                      : `-${formatNumber(Math.abs(realizedPnL))}`}{" "}
                    <span className="text-sm font-normal text-neutral-400">
                      원
                    </span>
                  </p>
                  <div className="mt-3 space-y-1 text-xs text-neutral-400 sm:text-[11px]">
                    <div className="flex justify-between">
                      <span>총 매수 금액</span>
                      <span>{formatNumber(buyTotal)} 원</span>
                    </div>
                    <div className="flex justify-between">
                      <span>실제 수령액</span>
                      <span>{formatNumber(netProceeds)} 원</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-neutral-800 bg-neutral-900/80 p-5 text-base shadow-md sm:bg-neutral-950/70 sm:p-4 sm:text-sm">
                  <h3 className="mb-2 text-sm font-semibold text-neutral-300 sm:text-xs">
                    수익률
                  </h3>
                  <p className={`text-3xl font-black sm:text-2xl ${pnlColorClass}`}>
                    {Number.isNaN(returnRate)
                      ? "-"
                      : returnRate > 0
                      ? `+${returnRate.toFixed(2)}%`
                      : `${returnRate.toFixed(2)}%`}
                  </p>
                  <p className="mt-3 text-xs text-neutral-500 sm:text-[11px]">
                    (최종 실현 손익 ÷ 총 매수 금액) × 100
                  </p>
                </div>
              </section>
            </>
          ) : (
            <>
              {/* 목표가 계산기 */}
              <section className="rounded-2xl border border-neutral-800 bg-neutral-950/70 p-6 shadow-sm sm:p-5">
                <h2 className="mb-5 text-base font-semibold text-neutral-200 sm:text-sm">
                  목표가 계산기
                </h2>

                <div className="grid gap-7 md:grid-cols-[3fr,2fr]">
                  {/* 매수 정보 재사용 */}
                  <div className="rounded-xl border border-neutral-800/80 bg-neutral-900/60 p-5 sm:p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-neutral-200 sm:text-xs">
                        분할 매수 정보
                      </h3>
                      <button
                        type="button"
                        onClick={() => addRow("buy")}
                        className="text-xs font-medium text-neutral-300 hover:text-white sm:text-[11px]"
                      >
                        + 행 추가
                      </button>
                    </div>
                    <div className="space-y-3">
                      {buyRows.map((row, idx) => {
                        const price = parseNumber(row.price);
                        const qty = parseNumber(row.qty);
                        const sum = price * qty;
                        return (
                          <div
                            key={`buy-target-${idx}`}
                            className="rounded-lg bg-neutral-950/40 p-3 sm:flex sm:items-end sm:gap-2.5 sm:p-2"
                          >
                            <div className="mb-2 flex gap-2 sm:mb-0 sm:flex-1">
                              <div className="flex-1">
                                <label className="mb-1 block text-xs text-neutral-400 sm:text-[11px]">
                                  매수 단가
                                </label>
                                <input
                                  inputMode="decimal"
                                  className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-base text-neutral-50 outline-none ring-0 transition focus:border-neutral-500 sm:px-2 sm:py-1.5 sm:text-sm"
                                  placeholder="0"
                                  value={row.price}
                                  onChange={(e) =>
                                    handleRowChange(
                                      "buy",
                                      idx,
                                      "price",
                                      e.target.value
                                    )
                                  }
                                />
                              </div>
                              <div className="flex-1">
                                <label className="mb-1 block text-xs text-neutral-400 sm:text-[11px]">
                                  수량
                                </label>
                                <input
                                  inputMode="decimal"
                                  className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-base text-neutral-50 outline-none ring-0 transition focus:border-neutral-500 sm:px-2 sm:py-1.5 sm:text-sm"
                                  placeholder="0"
                                  value={row.qty}
                                  onChange={(e) =>
                                    handleRowChange(
                                      "buy",
                                      idx,
                                      "qty",
                                      e.target.value
                                    )
                                  }
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 sm:ml-2 sm:w-32 sm:flex-col sm:items-end sm:justify-end">
                              <div className="text-xs text-neutral-500 sm:text-[11px]">
                                {sum > 0 ? formatNumber(sum) : ""}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeRow("buy", idx)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-neutral-800 text-sm text-neutral-400 hover:border-neutral-600 hover:text-neutral-100 sm:h-7 sm:w-7 sm:text-xs"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 space-y-1 text-xs text-neutral-400 sm:text-[11px]">
                      <div className="flex justify-between">
                        <span>총 매수 금액</span>
                        <span className="font-medium text-neutral-100">
                          {formatNumber(buyTotal)} 원
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>
                          매수 수수료 (
                          {buyFeeRatePctNum
                            .toFixed(3)
                            .replace(/0+$/, "")
                            .replace(/\.$/, "")}
                          %)
                        </span>
                        <span className="font-medium text-neutral-100">
                          {formatNumber(buyFee)} 원
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 목표 수익률 & 결과 */}
                  <div className="flex flex-col justify-between rounded-xl border border-neutral-800/80 bg-neutral-900/60 p-5 sm:p-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-neutral-200">
                        목표 수익률 (%)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          inputMode="decimal"
                          className="w-full rounded-md border border-neutral-800 bg-neutral-950 px-3 py-2.5 text-base text-neutral-50 outline-none ring-0 transition focus:border-neutral-500 sm:py-2 sm:text-sm"
                          placeholder="예: 10"
                          value={targetReturn}
                          onChange={(e) =>
                            setTargetReturn(formatInput(e.target.value))
                          }
                        />
                        <span className="text-sm text-neutral-400 sm:text-xs">%</span>
                      </div>

                      <div className="mt-4 space-y-1 text-xs text-neutral-400 sm:text-[11px]">
                        <div className="flex justify-between">
                          <span>목표 순수익 달성에 필요한 금액</span>
                          <span className="font-medium text-neutral-100">
                            {targetNet > 0 ? `${formatNumber(targetNet)} 원` : "-"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>필요 매도 총액 (세전)</span>
                          <span className="font-medium text-neutral-100">
                            {requiredSellTotal > 0
                              ? `${formatNumber(requiredSellTotal)} 원`
                              : "-"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>
                            예상 매도 수수료 (
                            {sellFeeRatePctNum.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}
                            %)
                          </span>
                          <span className="font-medium text-neutral-100">
                            {requiredSellTotal > 0
                              ? `${formatNumber(expectedSellFee)} 원`
                              : "-"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>
                            예상 증권거래세 (
                            {sellTaxRatePctNum.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}
                            %)
                          </span>
                          <span className="font-medium text-neutral-100">
                            {requiredSellTotal > 0
                              ? `${formatNumber(expectedSellTax)} 원`
                              : "-"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 rounded-lg bg-neutral-950/70 p-4 text-sm text-neutral-200 sm:text-xs">
                      {buyQty <= 0 || requiredSellTotal <= 0 || !Number.isFinite(requiredPricePerShare) ? (
                        <p className="text-neutral-400">
                          매수 정보와 목표 수익률을 입력하면 필요한 목표가를 계산해 드립니다.
                        </p>
                      ) : (
                        <>
                          <p className="mb-1 text-xs text-neutral-400 sm:text-[11px]">
                            필요 매도 단가 (Target Sell Price)
                          </p>
                          <p className="text-3xl font-bold tracking-tight text-red-500 sm:text-4xl">
                            {formatNumber(targetPriceTicked, 0)}
                            <span className="ml-1 text-sm font-medium text-neutral-300">
                              원
                            </span>
                          </p>
                          <p className="mt-3 text-xs leading-relaxed text-neutral-300 sm:text-[11px]">
                            목표 수익률{" "}
                            <span className="font-semibold">
                              {targetRateNumber.toFixed(2)}%
                            </span>
                            를 달성하려면 위 가격에 매도해야 합니다.
                          </p>
                          <p className="mt-2 text-xs text-neutral-500 sm:text-[11px]">
                            호가 단위{" "}
                            {formatNumber(targetTickSize, 0)}
                            원이 적용되었습니다.
                          </p>
                          <p className="mt-1 text-xs text-neutral-500 sm:text-[11px]">
                            (매도 금액에서 총{" "}
                            {totalSellCostPct.toFixed(3)
                              .replace(/0+$/, "")
                              .replace(/\.$/, "")}
                            %의 수수료·세금이 차감된 후 남는 금액이 목표 수익률을 만족하도록
                            역산)
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </main>

        <footer className="mt-7 border-t border-neutral-900 pt-4 text-xs text-neutral-500 sm:text-[11px]">
          모든 계산은{" "}
          <span className="font-medium">
            매수 수수료{" "}
            {buyFeeRatePctNum.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}
            %, 매도 수수료{" "}
            {sellFeeRatePctNum.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}
            %, 증권거래세{" "}
            {sellTaxRatePctNum.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}
            %
          </span>
          를 기준으로 합니다.
        </footer>

        {/* 설정 모달 */}
        {settingsOpen && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 px-4">
            <div className="w-full max-w-sm rounded-2xl border border-neutral-800 bg-neutral-950 p-5 shadow-xl">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-neutral-100">
                  수수료 / 세금 설정
                </h2>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-neutral-800 text-xs text-neutral-400 hover:border-neutral-600 hover:text-neutral-100"
                >
                  ×
                </button>
              </div>
              <div className="space-y-3 text-xs text-neutral-200">
                <div>
                  <label className="mb-1 block text-[11px] text-neutral-400">
                    매수 수수료율 (%)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      inputMode="decimal"
                      className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-sm text-neutral-50 outline-none ring-0 transition focus:border-neutral-500"
                      value={buyFeeRatePct}
                      onChange={(e) =>
                        setBuyFeeRatePct(formatInput(e.target.value))
                      }
                    />
                    <span className="text-[11px] text-neutral-500">%</span>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-neutral-400">
                    매도 수수료율 (%)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      inputMode="decimal"
                      className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-sm text-neutral-50 outline-none ring-0 transition focus:border-neutral-500"
                      value={sellFeeRatePct}
                      onChange={(e) =>
                        setSellFeeRatePct(formatInput(e.target.value))
                      }
                    />
                    <span className="text-[11px] text-neutral-500">%</span>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-neutral-400">
                    매도 세금율 (%)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      inputMode="decimal"
                      className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-sm text-neutral-50 outline-none ring-0 transition focus:border-neutral-500"
                      value={sellTaxRatePct}
                      onChange={(e) =>
                        setSellTaxRatePct(formatInput(e.target.value))
                      }
                    />
                    <span className="text-[11px] text-neutral-500">%</span>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setBuyFeeRatePct("0.015");
                      setSellFeeRatePct("0.015");
                      setSellTaxRatePct("0.2");
                    }}
                    className="rounded-full border border-neutral-700 px-3 py-1.5 text-[11px] font-medium text-neutral-200 hover:bg-neutral-900"
                  >
                    기본값으로 복원
                  </button>
                  <p className="text-[11px] text-neutral-500">
                    변경된 수수료/세율은 두 탭의 모든 계산에 즉시 반영됩니다.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
