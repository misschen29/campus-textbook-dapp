import { useEffect, useState, useCallback } from "react";
import { useWallet } from "../context/WalletContext.jsx";
import { fetchAllTextbooks, fetchCredit } from "../lib/contract.js";
import TextbookCard from "../components/TextbookCard.jsx";
import { shortAddress, formatDate } from "../lib/format.js";

/**
 * 卖家主页：按地址聚合其在售教材、信用画像与成交笔数
 * 从教材详情 / 看板点击卖家进入
 */
export default function SellerProfile({ sellerAddress, onSelect, onBack }) {
  const { provider, address } = useWallet();
  const [books, setBooks] = useState([]);
  const [credit, setCredit] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!provider || !sellerAddress) return;
    setLoading(true);
    try {
      const { list } = await fetchAllTextbooks(provider);
      setBooks(
        list.filter(
          (t) =>
            t.seller.toLowerCase() === sellerAddress.toLowerCase() && Number(t.status) !== 2
        )
      );
      setCredit(await fetchCredit(provider, sellerAddress));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [provider, sellerAddress]);

  useEffect(() => {
    load();
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const avg = credit && Number(credit.ratingCount) > 0 ? Number(credit.averageScore) / 100 : 0;
  const isMe = address && address.toLowerCase() === sellerAddress.toLowerCase();
  const listedCount = books.filter((t) => Number(t.status) === 0).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <button onClick={onBack} className="mb-4 text-sm text-slate-400 hover:text-white">
        ← 返回
      </button>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm text-slate-400">卖家主页{isMe ? "（我自己）" : ""}</div>
            <div className="mt-1 font-mono text-lg text-white">{shortAddress(sellerAddress)}</div>
          </div>
          <div className="flex gap-6 text-center">
            <div>
              <div className="text-2xl font-extrabold text-amber-300">{avg.toFixed(1)}</div>
              <div className="mt-1 text-xs text-slate-400">信用分</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-white">{credit ? Number(credit.completedDeals) : 0}</div>
              <div className="mt-1 text-xs text-slate-400">成交笔数</div>
            </div>
            <div>
              <div className="text-2xl font-extrabold text-white">{listedCount}</div>
              <div className="mt-1 text-xs text-slate-400">在售教材</div>
            </div>
          </div>
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-sm font-bold text-slate-300">全部教材（{books.length}）</h2>
      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 py-16 text-center text-sm text-slate-500">
          该卖家暂无教材
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((tb) => (
            <TextbookCard key={Number(tb.id)} textbook={tb} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}
