import { useEffect, useState, useCallback } from "react";
import { useWallet } from "../context/WalletContext.jsx";
import { fetchReceiptsOf } from "../lib/contract.js";
import { formatToken, shortAddress, formatDate } from "../lib/format.js";
import { TOKEN_SYMBOL } from "../config.js";

/**
 * 我的成交凭证：每笔完成订单铸造一枚 ERC721 链上凭证，
 * 记录订单、买卖双方、成交金额与时间，不可篡改、可溯源。
 */
export default function Receipts() {
  const { provider, address } = useWallet();
  const [receipts, setReceipts] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!provider || !address) return;
    setLoading(true);
    try {
      setReceipts(await fetchReceiptsOf(provider, address));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [provider, address]);

  useEffect(() => {
    load();
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  if (!address) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="text-5xl">🔐</div>
        <p className="mt-4 text-slate-400">请先选择演示账户或连接钱包查看成交凭证</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-extrabold text-white">我的成交凭证</h1>
        <p className="mt-2 text-sm text-slate-400">
        每笔完成交易为买卖双方各铸造一枚链上 NFT 凭证（CTR），记录双方、金额与时间，上链存证不可篡改
        </p>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : receipts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 py-20 text-center">
          <div className="text-5xl">🎫</div>
          <p className="mt-4 text-slate-400">暂无成交凭证，完成一笔交易并确认收货后会自动铸造</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {receipts.map(({ tokenId, order, data, role, counterparty }) => (
            <div
              key={tokenId}
              className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 backdrop-blur"
            >
              <div className="flex items-center justify-between bg-gradient-to-r from-indigo-500/20 to-purple-500/20 px-5 py-3">
                <span className="text-sm font-bold text-white">凭证 #{tokenId}</span>
                <span className="flex items-center gap-2">
                  <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 text-[11px] text-indigo-200">
                    {role === "buyer" ? "我是买家" : "我是卖家"}
                  </span>
                  <span className="rounded-md bg-black/30 px-2 py-0.5 text-[11px] font-mono text-indigo-200">CTR</span>
                </span>
              </div>
              <div className="space-y-2 p-5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">所属订单</span>
                  <span className="font-mono text-slate-200">#{Number(order.id)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">交易对方</span>
                  <span className="font-mono text-slate-200">{shortAddress(counterparty)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">成交金额</span>
                  <span className="font-bold text-indigo-200">
                    {formatToken(data.amount)} {TOKEN_SYMBOL}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">成交时间</span>
                  <span className="text-slate-300">{formatDate(data.timestamp)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
