import { useEffect, useState, useCallback } from "react";
import { useWallet } from "../context/WalletContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { fetchMyOrders, getReadContract, getWriteContract } from "../lib/contract.js";
import { explainError } from "../lib/errors.js";
import { formatToken, shortAddress, formatDate } from "../lib/format.js";
import { ORDER_STATUS, TOKEN_SYMBOL } from "../config.js";
import RatingModal from "../components/RatingModal.jsx";

/**
 * 我的订单页：展示与当前钱包相关的订单（作为买家或卖家）
 * - 待收货（Created）：买家可「确认收货」或「取消订单」
 * - 已完成（Completed）：若自己还未评价，显示「去评价」按钮 → 弹出 RatingModal
 * - 已取消（Cancelled）：仅展示
 */
export default function MyOrders() {
  const { provider, signer, address, isRightChain, mode, localRole } = useWallet();
  const showToast = useToast();

  const [orders, setOrders] = useState([]);
  const [bookMap, setBookMap] = useState({}); // textbookId -> title
  const [loading, setLoading] = useState(true);
  const [ratingOrder, setRatingOrder] = useState(null); // 当前评价的订单
  const [ownerAddr, setOwnerAddr] = useState(null);
  const [disputeOrder, setDisputeOrder] = useState(null); // 正在发起争议的订单
  const [disputeReason, setDisputeReason] = useState("");

  const load = useCallback(async () => {
    if (!provider || !address) return;
    setLoading(true);
    try {
      const list = await fetchMyOrders(provider, address);
      setOrders(list);
      const contract = getReadContract(provider);
      try {
        setOwnerAddr((await contract.owner()).toLowerCase());
      } catch {
        setOwnerAddr(null);
      }
      // 批量查教材名
      const map = {};
      for (const o of list) {
        const tid = Number(o.textbookId);
        if (!map[tid]) {
          try {
            const tb = await contract.textbooks(tid);
            map[tid] = tb.title;
          } catch {
            map[tid] = `教材 #${tid}`;
          }
        }
      }
      setBookMap(map);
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

  const runTx = async (fn, pendingMsg, successMsg, onSuccess) => {
    if (!signer) return showToast("请先选择演示账户或连接钱包", "error");
    if (!isRightChain) return showToast("当前网络与合约部署网络不一致，请检查网络", "error");
    try {
      showToast(pendingMsg, "info");
      const tx = await fn();
      await tx.wait();
      showToast(successMsg, "success");
      load();
      if (onSuccess) onSuccess();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    }
  };

  const confirmReceipt = (orderId) =>
    runTx(
      () => getWriteContract(signer).confirmReceipt(orderId),
      "正在确认收货，合约将结算资金给卖家...",
      "确认收货成功！资金已结算给卖家，请完成信用评价"
    );

  const cancelOrder = (orderId) =>
    runTx(
      () => getWriteContract(signer).cancelOrder(orderId),
      "正在取消订单，资金将原路退回...",
      "订单已取消，资金已退还"
    );

  const settleTimeout = (orderId) =>
    runTx(
      () => getWriteContract(signer).autoSettle(orderId),
      "正在触发超时自动结算...",
      "已按超时规则结算给卖家"
    );

  const submitDispute = (orderId) =>
    runTx(
      () => getWriteContract(signer).openDispute(orderId, disputeReason.trim()),
      "正在提交争议申请...",
      "争议已提交，等待平台裁决",
      () => setDisputeOrder(null)
    );

  const resolveDispute = (orderId, refundToBuyer) =>
    runTx(
      () => getWriteContract(signer).resolveDispute(orderId, refundToBuyer),
      "平台正在裁决争议...",
      refundToBuyer ? "已裁决退款给买家，教材恢复在售" : "已裁决放款给卖家"
    );

  if (!address) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="text-5xl">🔐</div>
        <p className="mt-4 text-slate-400">请先在右上角选择演示账户或连接钱包查看订单</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-extrabold text-white">我的订单</h1>
        <p className="mt-2 text-sm text-slate-400">
          资金托管 · 确认收货结算 · 完成后请互评信用（上链存证）
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 py-20 text-center">
          <div className="text-5xl">📦</div>
          <p className="mt-4 text-slate-400">暂无订单，去市场买一本教材吧</p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const oid = Number(order.id);
            const status = Number(order.status);
            const isBuyer = order.buyer.toLowerCase() === address.toLowerCase();
            const myRole = isBuyer ? "买家" : "卖家";
            const counterparty = isBuyer ? order.seller : order.buyer;
            const iRated = isBuyer ? order.buyerRated : order.sellerRated;
            const fullyRated = order.buyerRated && order.sellerRated;
            const isOwner = ownerAddr && address.toLowerCase() === ownerAddr;

            return (
              <div
                key={oid}
                className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur animate-fade-in"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">
                        订单 #{oid}
                      </span>
                      <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                        我是{myRole}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          status === 0
                            ? "bg-sky-500/15 text-sky-300"
                            : status === 1
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-slate-500/15 text-slate-400"
                        }`}
                      >
                        {ORDER_STATUS[status]}
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm text-slate-300">
                      📖 {bookMap[Number(order.textbookId)] || `教材 #${order.textbookId}`}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      对方：<span className="font-mono">{shortAddress(counterparty)}</span>
                      {" · "}下单时间：{formatDate(order.createdAt)}
                    </div>
                    {status === 3 && order.disputeReason && (
                      <div className="mt-1 text-xs text-amber-200/80">争议说明：{order.disputeReason}</div>
                    )}
                    {status === 1 && Number(order.receiptTokenId) > 0 && (
                      <div className="mt-1 text-xs text-indigo-200/80">
                        🎫 成交凭证 #{Number(order.receiptTokenId)}（NFT 已上链）
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 to-purple-300">
                      {formatToken(order.amount)}{" "}
                      <span className="text-xs text-slate-400">{TOKEN_SYMBOL}</span>
                    </div>
                  </div>
                </div>

                {/* 操作区 */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {status === 0 && (
                    <>
                      {isBuyer && (
                        <button
                          onClick={() => confirmReceipt(oid)}
                          className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                        >
                          ✓ 确认收货（结算）
                        </button>
                      )}
                      {isBuyer && (
                        <button
                          onClick={() => cancelOrder(oid)}
                          className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-300 hover:bg-rose-500/20"
                        >
                          取消订单（退款）
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setDisputeOrder(oid);
                          setDisputeReason("");
                        }}
                        className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-200 hover:bg-amber-500/20"
                      >
                        ⚠ 发起争议
                      </button>
                      <button
                        onClick={() => settleTimeout(oid)}
                        className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-white/10"
                      >
                        ⏱ 超时自动结算
                      </button>
                    </>
                  )}
                  {status === 3 && (
                    <>
                      <span className="rounded-lg bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300">
                        争议待裁决
                      </span>
                      {isOwner ? (
                        <>
                          <button
                            onClick={() => resolveDispute(oid, true)}
                            className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-sm font-medium text-rose-300 hover:bg-rose-500/20"
                          >
                            裁决：退款买家
                          </button>
                          <button
                            onClick={() => resolveDispute(oid, false)}
                            className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                          >
                            裁决：放款卖家
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-500">等待平台（管理员）裁决</span>
                      )}
                    </>
                  )}
                  {status === 1 && (
                    <>
                      {fullyRated ? (
                        <span className="rounded-lg bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                          ✓ 双方已完成信用评价（闭环完成）
                        </span>
                      ) : iRated ? (
                        <span className="rounded-lg bg-slate-500/10 px-3 py-1.5 text-xs text-slate-400">
                          你已评价，等待对方评价
                        </span>
                      ) : (
                        <button
                          onClick={() => setRatingOrder(oid)}
                          className="animate-pulse rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                        >
                          ⭐ 去评价（上链存证）
                        </button>
                      )}
                    </>
                  )}
                  {status === 2 && (
                    <span className="text-xs text-slate-500">订单已取消</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {ratingOrder && (
        <RatingModal
          orderId={ratingOrder}
          onClose={() => setRatingOrder(null)}
          onRated={() => {
            setRatingOrder(null);
            load();
          }}
        />
      )}

      {disputeOrder != null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setDisputeOrder(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-white">发起争议 · 订单 #{disputeOrder}</h3>
            <p className="mt-1 text-xs text-slate-400">
              争议提交后进入平台裁决流程：退款则代币退回买家、教材恢复在售；放款则结算给卖家。
            </p>
            <textarea
              className="mt-4 w-full rounded-xl border border-white/10 bg-slate-800/60 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-amber-400"
              rows={3}
              placeholder="说明争议原因，例如：教材与描述不符、未按时发货、成色争议等"
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setDisputeOrder(null)}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 hover:bg-white/10"
              >
                取消
              </button>
              <button
                onClick={() => submitDispute(disputeOrder)}
                className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                提交争议
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
