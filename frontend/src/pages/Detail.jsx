import { useEffect, useState, useCallback } from "react";
import { ethers } from "ethers";
import { useWallet } from "../context/WalletContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  getReadContract,
  getWriteContract,
  getTokenWrite,
  fetchOffers,
  fetchCredit,
  fetchBalances,
  nextNonce,
} from "../lib/contract.js";
import { explainError } from "../lib/errors.js";
import {
  formatToken,
  shortAddress,
  conditionShort,
  formatDate,
} from "../lib/format.js";
import {
  CONDITION_LABELS,
  TEXTBOOK_STATUS,
  TOKEN_SYMBOL,
  getCoverGradient,
  CONTRACT_ADDRESS,
} from "../config.js";

const OFFER_STATUS = ["待处理", "已接受", "已拒绝", "已撤回"];

/**
 * 教材详情页：完整信息、卖家信用、立即购买、发起报价、报价处理（接受/拒绝/撤回）
 */
export default function Detail({ textbookId, onBack, onRefresh, onOpenSeller }) {
  const { provider, signer, address, isRightChain } = useWallet();
  const showToast = useToast();

  const [tb, setTb] = useState(null);
  const [sellerCredit, setSellerCredit] = useState(null);
  const [offers, setOffers] = useState([]);
  const [offerAmount, setOfferAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [myBalance, setMyBalance] = useState(0n);

  const load = useCallback(async () => {
    if (!provider || textbookId == null) return;
    try {
      const contract = getReadContract(provider);
      const info = await contract.textbooks(textbookId);
      setTb(info);
      setSellerCredit(await fetchCredit(provider, info.seller));
      setOffers(await fetchOffers(provider, textbookId));
      if (address) {
        const { ct } = await fetchBalances(provider, address);
        setMyBalance(ct);
      }
    } catch (e) {
      console.error(e);
    }
  }, [provider, textbookId, address]);

  useEffect(() => {
    load();
  }, [load]);

  const guard = () => {
    if (!signer) {
      showToast("请先选择演示账户或连接钱包", "error");
      return false;
    }
    if (!isRightChain) {
      showToast("当前网络与合约部署网络不一致，请检查网络", "error");
      return false;
    }
    return true;
  };

  const approveIfNeeded = async (amount, nonce) => {
    const token = getTokenWrite(signer);
    const market = getWriteContract(signer);
    const marketAddr = await market.getAddress();
    const allowance = await token.allowance(address, marketAddr);
    if (allowance < amount) {
      showToast("正在授权代币划扣...", "info");
      const tx = await token.approve(marketAddr, amount, { nonce });
      await tx.wait();
      return { approved: true };
    }
    return { approved: false };
  };

  const handleBuy = async () => {
    if (!guard() || !tb) return;
    // 实时从链上读取余额，避免使用尚未就绪或过期的本地缓存
    let liveCt = myBalance;
    let balanceOk = false;
    try {
      const bal = await fetchBalances(provider, address);
      liveCt = bal.ct;
      setMyBalance(bal.ct);
      balanceOk = true;
    } catch (e) {
      console.error("余额读取失败，跳过本地预检", e);
    }
    if (balanceOk && liveCt < tb.price) {
      showToast(
        `CTK 余额不足：当前 ${formatToken(liveCt)} ${TOKEN_SYMBOL}，需 ${formatToken(tb.price)} ${TOKEN_SYMBOL}，请先到「钱包资产」兑换`,
        "error"
      );
      return;
    }
    setBusy(true);
    try {
      const market = getWriteContract(signer);
      const nonce0 = await nextNonce(provider, address);
      const approval = await approveIfNeeded(tb.price, nonce0);
      const nonce1 = approval.approved ? nonce0 + 1 : nonce0;
      showToast("正在提交购买交易，代币将托管到合约...", "info");
      const tx = await market.createOrder(textbookId, { nonce: nonce1 });
      await tx.wait();
      showToast("下单成功！代币已托管，等待确认收货", "success");
      onRefresh?.();
      load();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleMakeOffer = async () => {
    if (!guard() || !tb) return;
    const amt = Number(offerAmount);
    if (!amt || amt <= 0) return showToast("请输入报价金额", "error");
    const amount = ethers.parseUnits(offerAmount, 18);
    let liveCt = myBalance;
    let balanceOk = false;
    try {
      const bal = await fetchBalances(provider, address);
      liveCt = bal.ct;
      setMyBalance(bal.ct);
      balanceOk = true;
    } catch (e) {
      console.error("余额读取失败，跳过本地预检", e);
    }
    if (balanceOk && liveCt < amount) {
      showToast(
        `CTK 余额不足：当前 ${formatToken(liveCt)} ${TOKEN_SYMBOL}，报价需 ${formatToken(amount)} ${TOKEN_SYMBOL}`,
        "error"
      );
      return;
    }
    setBusy(true);
    try {
      const market = getWriteContract(signer);
      const nonce0 = await nextNonce(provider, address);
      const approval = await approveIfNeeded(amount, nonce0);
      const nonce1 = approval.approved ? nonce0 + 1 : nonce0;
      showToast("正在提交报价，报价代币将托管到合约...", "info");
      const tx = await market.makeOffer(textbookId, amount, { nonce: nonce1 });
      await tx.wait();
      showToast("报价成功，等待卖家处理", "success");
      setOfferAmount("");
      load();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleOfferAction = async (offerId, action) => {
    if (!guard()) return;
    setBusy(true);
    try {
      const market = getWriteContract(signer);
      let tx;
      if (action === "accept") tx = await market.acceptOffer(offerId);
      else if (action === "reject") tx = await market.rejectOffer(offerId);
      else tx = await market.cancelOffer(offerId);
      await tx.wait();
      showToast("操作成功", "success");
      onRefresh?.();
      load();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    } finally {
      setBusy(false);
    }
  };

  if (!tb) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center text-slate-400">
        教材加载中...
      </div>
    );
  }

  const status = Number(tb.status);
  const isMine = address && tb.seller.toLowerCase() === address.toLowerCase();
  const avg = sellerCredit && Number(sellerCredit.ratingCount) > 0
    ? Number(sellerCredit.averageScore) / 100
    : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <button onClick={onBack} className="mb-4 text-sm text-slate-400 hover:text-white">
        ← 返回市场
      </button>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 backdrop-blur">
        <div className={`flex h-48 items-center justify-center bg-gradient-to-br ${getCoverGradient(Number(tb.id))}`}>
          <span className="text-6xl font-black text-white/90 drop-shadow-lg">{tb.title?.[0] || "📖"}</span>
        </div>
        <div className="space-y-3 p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-white">{tb.title}</h1>
              <div className="mt-1 text-sm text-slate-400">作者：{tb.author || "—"} · 课程：{tb.courseCode || "—"}</div>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${
              status === 0 ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-500/15 text-slate-400"
            }`}>
              {TEXTBOOK_STATUS[status]}
            </span>
          </div>

          <div className="flex flex-wrap gap-3 text-xs text-slate-400">
            <span className="rounded-md bg-white/5 px-2 py-1">成色：{conditionShort(tb.condition)}（{CONDITION_LABELS[Number(tb.condition)]}）</span>
            <span className="rounded-md bg-white/5 px-2 py-1">卖家信用：{avg.toFixed(1)} 分 · 成交 {Number(sellerCredit?.completedDeals || 0)} 笔</span>
          </div>

          <div className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 to-purple-300">
            {formatToken(tb.price)} <span className="text-sm font-medium text-slate-400">{TOKEN_SYMBOL}</span>
          </div>
          <div className="text-xs text-slate-500">
            卖家：
            <button
              onClick={() => onOpenSeller?.(tb.seller)}
              className="font-mono text-indigo-300 hover:underline"
            >
              {shortAddress(tb.seller)}
            </button>
          </div>

          {status === 0 && !isMine && (
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={handleBuy}
                disabled={busy}
                className="flex-1 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
              >
                立即购买
              </button>
            </div>
          )}
          {status === 0 && !isMine && (
            <p className="text-xs text-slate-500">
              我的 {TOKEN_SYMBOL} 余额：<span className="font-mono text-indigo-200">{formatToken(myBalance)}</span>
              {myBalance < tb.price && (
                <span className="ml-2 text-rose-300">余额不足，需先兑换代币</span>
              )}
            </p>
          )}
          {status === 0 && !isMine && (
            <div className="flex gap-3">
              <input
                className="flex-1 rounded-xl border border-white/10 bg-slate-800/60 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
                placeholder={`报价（${TOKEN_SYMBOL}），低于挂牌价议价`}
                value={offerAmount}
                onChange={(e) => setOfferAmount(e.target.value)}
              />
              <button
                onClick={handleMakeOffer}
                disabled={busy}
                className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-5 py-2.5 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-60"
              >
                发起报价
              </button>
            </div>
          )}
          {isMine && <p className="text-xs text-slate-500">这是你发布的教材，可在下方处理买家报价。</p>}
        </div>
      </div>

      {/* 报价列表 */}
      <h2 className="mb-3 mt-8 text-sm font-bold text-slate-300">买家报价（{offers.length}）</h2>
      {offers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 py-10 text-center text-sm text-slate-500">
          暂无报价
        </div>
      ) : (
        <div className="space-y-3">
          {offers.map((o) => {
            const oid = Number(o.id);
            const st = Number(o.status);
            const isOfferBuyer = address && o.buyer.toLowerCase() === address.toLowerCase();
            return (
              <div key={oid} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-300">
                    <span className="font-mono">{shortAddress(o.buyer)}</span> 报价{" "}
                    <span className="font-bold text-indigo-200">{formatToken(o.amount)} {TOKEN_SYMBOL}</span>
                  </span>
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                    st === 0 ? "bg-sky-500/15 text-sky-300" : "bg-slate-500/15 text-slate-400"
                  }`}>
                    {OFFER_STATUS[st]}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-500">报价时间：{formatDate(o.createdAt)}</div>
                {st === 0 && (
                  <div className="mt-3 flex gap-2">
                    {isMine && (
                      <>
                        <button
                          onClick={() => handleOfferAction(oid, "accept")}
                          disabled={busy}
                          className="rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
                        >
                          接受报价
                        </button>
                        <button
                          onClick={() => handleOfferAction(oid, "reject")}
                          disabled={busy}
                          className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-4 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-60"
                        >
                          拒绝
                        </button>
                      </>
                    )}
                    {isOfferBuyer && (
                      <button
                        onClick={() => handleOfferAction(oid, "cancel")}
                        disabled={busy}
                        className="rounded-lg border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 disabled:opacity-60"
                      >
                        撤回报价
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
