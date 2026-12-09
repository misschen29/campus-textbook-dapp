import { useEffect, useState, useCallback } from "react";
import { ethers } from "ethers";
import { useWallet } from "../context/WalletContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  getReadContract,
  getTokenWrite,
  fetchBalances,
  nextNonce,
} from "../lib/contract.js";
import { formatEth, formatToken, shortAddress } from "../lib/format.js";
import { explainError } from "../lib/errors.js";
import { ETH_RATE, TOKEN_SYMBOL } from "../config.js";

/**
 * 钱包资产页：展示 ETH / CTK 余额，支持
 *  - ETH 兑换 CTK（buyTokens）
 *  - CTK 赎回 ETH（sellTokens，需先授权市场合约划扣）
 *  - CTK 点对点转账（token.transfer）
 */
export default function Wallet() {
  const { provider, signer, address, mode, isRightChain } = useWallet();
  const showToast = useToast();

  const [balances, setBalances] = useState({ eth: 0n, ct: 0n });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [buyEth, setBuyEth] = useState("");
  const [sellCtk, setSellCtk] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [transferAmount, setTransferAmount] = useState("");

  const load = useCallback(async () => {
    if (!provider || !address) return;
    setLoading(true);
    try {
      setBalances(await fetchBalances(provider, address));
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

  // ETH -> CTK
  const handleBuy = async () => {
    if (!guard()) return;
    const ethAmt = Number(buyEth);
    if (!ethAmt || ethAmt <= 0) return showToast("请输入要兑换的 ETH 数量", "error");
    setBusy(true);
    try {
      const market = getReadContract(signer);
      const nonce = await nextNonce(provider, address);
      showToast("正在兑换代币上链...", "info");
      const tx = await market.buyTokens({ value: ethers.parseEther(buyEth), nonce });
      await tx.wait();
      showToast(`兑换成功：约 ${(ethAmt * ETH_RATE).toFixed(2)} ${TOKEN_SYMBOL}`, "success");
      setBuyEth("");
      load();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    } finally {
      setBusy(false);
    }
  };

  // CTK -> ETH
  const handleSell = async () => {
    if (!guard()) return;
    const ctkAmt = Number(sellCtk);
    if (!ctkAmt || ctkAmt <= 0) return showToast("请输入要赎回的代币数量", "error");
    setBusy(true);
    try {
      const market = getReadContract(signer);
      const token = getTokenWrite(signer);
      const amount = ethers.parseUnits(sellCtk, 18);
      const nonce = await nextNonce(provider, address);
      showToast("正在授权并赎回代币...", "info");
      const approveTx = await token.approve(await market.getAddress(), amount, { nonce });
      await approveTx.wait();
      const tx = await market.sellTokens(amount, { nonce: nonce + 1 });
      await tx.wait();
      showToast(`赎回成功：约 ${(ctkAmt / ETH_RATE).toFixed(4)} ETH`, "success");
      setSellCtk("");
      load();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    } finally {
      setBusy(false);
    }
  };

  // 点对点转账 CTK
  const handleTransfer = async () => {
    if (!guard()) return;
    if (!ethers.isAddress(transferTo)) return showToast("接收地址格式不正确", "error");
    const amt = Number(transferAmount);
    if (!amt || amt <= 0) return showToast("请输入转账数量", "error");
    setBusy(true);
    try {
      const token = getTokenWrite(signer);
      const nonce = await nextNonce(provider, address);
      showToast("正在提交转账交易...", "info");
      const tx = await token.transfer(transferTo, ethers.parseUnits(transferAmount, 18), { nonce });
      await tx.wait();
      showToast("转账成功", "success");
      setTransferTo("");
      setTransferAmount("");
      load();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    } finally {
      setBusy(false);
    }
  };

  if (!address) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="text-5xl">🔐</div>
        <p className="mt-4 text-slate-400">请先在右上角选择演示账户或连接钱包查看资产</p>
      </div>
    );
  }

  const inputCls =
    "w-full rounded-xl border border-white/10 bg-slate-800/60 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400 transition";

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-extrabold text-white">钱包资产</h1>
        <p className="mt-2 text-sm text-slate-400">
          汇率 1 ETH = {ETH_RATE} {TOKEN_SYMBOL} · 代币与余额均从链上读取
        </p>
      </div>

      {/* 余额卡片 */}
      <div className="mb-6 grid grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <div className="text-xs text-slate-400">ETH 余额</div>
          <div className="mt-2 text-2xl font-extrabold text-white">
            {loading ? "..." : formatEth(balances.eth)}
          </div>
        </div>
        <div className="rounded-2xl border border-indigo-400/20 bg-indigo-500/10 p-5">
          <div className="text-xs text-indigo-200">{TOKEN_SYMBOL} 余额</div>
          <div className="mt-2 text-2xl font-extrabold text-indigo-200">
            {loading ? "..." : formatToken(balances.ct)}
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* 买币 */}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h3 className="font-bold text-white">ETH 兑换 {TOKEN_SYMBOL}</h3>
          <p className="mt-1 text-xs text-slate-500">用 ETH 按汇率换取校内代币，用于下单与报价</p>
          <input
            className={`${inputCls} mt-4`}
            placeholder="输入 ETH 数量，如 0.02"
            value={buyEth}
            onChange={(e) => setBuyEth(e.target.value)}
          />
          <button
            onClick={handleBuy}
            disabled={busy}
            className="mt-3 w-full rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            兑换 {TOKEN_SYMBOL}
          </button>
        </div>

        {/* 卖币 */}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h3 className="font-bold text-white">{TOKEN_SYMBOL} 赎回 ETH</h3>
          <p className="mt-1 text-xs text-slate-500">把代币按汇率赎回为 ETH，需先授权划扣</p>
          {mode === "metamask" && (
            <p className="mt-2 rounded-md bg-amber-500/10 px-2 py-1 text-[11px] text-amber-300">
              Sepolia 测试网合约未注入 ETH 赎回储备，赎回功能仅本地演示可用
            </p>
          )}
          <input
            className={`${inputCls} mt-4`}
            placeholder={`输入 ${TOKEN_SYMBOL} 数量，如 10`}
            value={sellCtk}
            disabled={mode === "metamask"}
            onChange={(e) => setSellCtk(e.target.value)}
          />
          <button
            onClick={handleSell}
            disabled={busy || mode === "metamask"}
            className="mt-3 w-full rounded-xl border border-emerald-400/30 bg-emerald-500/10 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            赎回 ETH
          </button>
        </div>

        {/* 点对点转账 */}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 md:col-span-2">
          <h3 className="font-bold text-white">点对点转账 {TOKEN_SYMBOL}</h3>
          <p className="mt-1 text-xs text-slate-500">向任意链上地址转币，转账记录永久上链</p>
          <div className="mt-4 grid gap-3 md:grid-cols-[1fr_160px_auto]">
            <input
              className={inputCls}
              placeholder="接收地址 0x..."
              value={transferTo}
              onChange={(e) => setTransferTo(e.target.value)}
            />
            <input
              className={inputCls}
              placeholder={`数量 ${TOKEN_SYMBOL}`}
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
            />
            <button
              onClick={handleTransfer}
              disabled={busy}
              className="rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              转账
            </button>
          </div>
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-slate-600">
        当前地址：<span className="font-mono text-slate-400">{shortAddress(address)}</span>
      </p>
    </div>
  );
}
