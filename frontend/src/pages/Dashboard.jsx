import { useEffect, useState, useCallback } from "react";
import { useWallet } from "../context/WalletContext.jsx";
import { fetchDashboard } from "../lib/contract.js";
import { formatToken, shortAddress } from "../lib/format.js";
import { TOKEN_SYMBOL } from "../config.js";

/**
 * 市场看板：链上成交概览 + 信用榜 / 成交榜
 * 数据全部从合约实时读取，不做本地臆造统计
 */
export default function Dashboard() {
  const { provider, address } = useWallet();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!provider) return;
    setLoading(true);
    try {
      setData(await fetchDashboard(provider));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    load();
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const stats = data
    ? [
        { label: "在售教材", value: data.listed, icon: "📚" },
        { label: "累计订单", value: data.totalOrders, icon: "🧾" },
        { label: "已成交", value: data.completed, icon: "🤝" },
        { label: "成交总额", value: `${formatToken(data.totalVolume)} ${TOKEN_SYMBOL}`, icon: "💰" },
      ]
    : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-extrabold text-white md:text-4xl">市场看板</h1>
        <p className="mt-2 text-sm text-slate-400">链上成交概览 · 信用与成交排行（数据实时来自智能合约）</p>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
                <div className="text-2xl">{s.icon}</div>
                <div className="mt-1 text-xl font-extrabold text-white">{s.value}</div>
                <div className="mt-1 text-xs text-slate-400">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <RankingCard
              title="🏆 信用榜"
              hint="按信用平均分排序"
              rows={data.creditRanking}
              address={address}
              render={(p) => (
                <span className="text-amber-300">{"★".repeat(Math.round(p.averageScore))}{"☆".repeat(5 - Math.round(p.averageScore))}</span>
              )}
              sub={(p) => `${p.deals} 笔成交 · ${p.ratingCount} 次评价`}
            />
            <RankingCard
              title="📈 成交榜"
              hint="按成交笔数排序"
              rows={data.dealRanking}
              address={address}
              render={(p) => <span className="text-indigo-200">{p.deals} 笔</span>}
              sub={(p) => `信用 ${p.averageScore.toFixed(1)} 分`}
            />
          </div>
        </>
      )}
    </div>
  );
}

function RankingCard({ title, hint, rows, address, render, sub }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
      <div className="mb-1 flex items-baseline justify-between">
        <h2 className="text-base font-bold text-white">{title}</h2>
        <span className="text-[11px] text-slate-500">{hint}</span>
      </div>
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">暂无交易参与方</p>
      ) : (
        <div className="mt-3 space-y-2">
          {rows.map((p, idx) => {
            const isMe = address && p.address.toLowerCase() === address.toLowerCase();
            return (
              <div
                key={p.address}
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 ${
                  isMe ? "bg-indigo-500/10 ring-1 ring-indigo-400/30" : "bg-white/5"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 text-center text-sm font-bold text-slate-400">{idx + 1}</span>
                  <span className="font-mono text-sm text-slate-200">{shortAddress(p.address)}</span>
                  {isMe && <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] text-indigo-200">我</span>}
                </div>
                <div className="text-right text-xs">
                  <div>{render(p)}</div>
                  <div className="text-slate-500">{sub(p)}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
