import { useEffect, useState, useCallback } from "react";
import { useWallet } from "../context/WalletContext.jsx";
import { getReadContract, fetchMyOrders, fetchCredit } from "../lib/contract.js";
import { shortAddress, formatDate } from "../lib/format.js";

/**
 * 个人信用页：展示本人信用平均分、成交笔数、收到的评价明细
 */
export default function Credit() {
  const { provider, address } = useWallet();
  const [credit, setCredit] = useState(null);
  const [ratings, setRatings] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!provider || !address) return;
    setLoading(true);
    try {
      const c = await fetchCredit(provider, address);
      setCredit(c);

      const contract = getReadContract(provider);
      const orders = await fetchMyOrders(provider, address);
      const details = [];
      for (const o of orders) {
        const list = await contract.getOrderRatings(Number(o.id));
        for (const r of list) {
          if (r.to && r.to.toLowerCase() === address.toLowerCase()) {
            details.push({ orderId: Number(o.id), from: r.from, score: Number(r.score), comment: r.comment, ts: Number(r.timestamp) });
          }
        }
      }
      setRatings(details.sort((a, b) => b.orderId - a.orderId));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [provider, address]);

  useEffect(() => {
    load();
  }, [load]);

  if (!address) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="text-5xl">🔐</div>
        <p className="mt-4 text-slate-400">请先在右上角选择演示账户或连接钱包查看信用</p>
      </div>
    );
  }

  const avg = credit && Number(credit.ratingCount) > 0 ? Number(credit.averageScore) / 100 : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-extrabold text-white">我的信用</h1>
        <p className="mt-2 text-sm text-slate-400">信用评价上链存证，不可篡改，跨交易长期累计</p>
      </div>

      <div className="mb-6 grid grid-cols-3 gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
          <div className="text-2xl font-extrabold text-amber-300">{avg.toFixed(1)}</div>
          <div className="mt-1 text-xs text-slate-400">信用平均分</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
          <div className="text-2xl font-extrabold text-white">{credit ? Number(credit.completedDeals) : 0}</div>
          <div className="mt-1 text-xs text-slate-400">成交笔数</div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
          <div className="text-2xl font-extrabold text-white">{credit ? Number(credit.ratingCount) : 0}</div>
          <div className="mt-1 text-xs text-slate-400">收到评价</div>
        </div>
      </div>

      <h2 className="mb-3 text-sm font-bold text-slate-300">收到的评价明细</h2>
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : ratings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center text-slate-400">
          暂无评价，完成一笔交易并互评后会展示在这里
        </div>
      ) : (
        <div className="space-y-3">
          {ratings.map((r) => (
            <div key={r.orderId + r.from} className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">订单 #{r.orderId}</span>
                <span className="text-amber-300">{"★".repeat(r.score)}{"☆".repeat(5 - r.score)}</span>
              </div>
              <p className="mt-2 text-sm text-slate-300">“{r.comment || "（无评语）"}”</p>
              <div className="mt-2 text-xs text-slate-500">
                来自 <span className="font-mono">{shortAddress(r.from)}</span> · {formatDate(r.ts)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
