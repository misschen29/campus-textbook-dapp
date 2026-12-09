import { useState } from "react";
import { useWallet } from "../context/WalletContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { getWriteContract } from "../lib/contract.js";
import { explainError } from "../lib/errors.js";

/**
 * 信用评价弹窗：打星 1-5 + 评论，提交调用合约 rateCounterparty（上链存证）
 * @param {number} orderId
 * @param {string} role  当前用户是 'buyer' 还是 'seller'（决定评价谁）
 * @param {function} onClose
 * @param {function} onRated 评价成功后的回调（刷新列表）
 */
export default function RatingModal({ orderId, onClose, onRated }) {
  const { signer } = useWallet();
  const showToast = useToast();
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!signer) return showToast("请先连接钱包", "error");
    setSubmitting(true);
    try {
      const contract = getWriteContract(signer);
      showToast("正在提交评价上链...", "info");
      const tx = await contract.rateCounterparty(orderId, score, comment);
      await tx.wait();
      showToast("评价已上链存证，不可篡改！", "success");
      onRated?.();
      onClose();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md animate-fade-in rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-lg font-bold text-white">信用评价（上链存证）</h3>
        <p className="mt-1 text-xs text-slate-400">
          订单 #{orderId} · 评价将永久写入区块链，不可篡改
        </p>

        {/* 打星 */}
        <div className="mt-5 flex items-center justify-center gap-2">
          {[1, 2, 3, 4, 5].map((s) => (
            <button
              key={s}
              onClick={() => setScore(s)}
              className={`text-4xl transition hover:scale-110 ${
                s <= score ? "text-amber-400" : "text-slate-600"
              }`}
            >
              ★
            </button>
          ))}
        </div>
        <div className="mt-1 text-center text-sm font-semibold text-amber-300">
          {score} 分
        </div>

        {/* 评论 */}
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="写下你的评价（链上存证，建议简短）..."
          rows={3}
          className="mt-4 w-full resize-none rounded-xl border border-white/10 bg-slate-800 p-3 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400"
        />

        <div className="mt-5 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-white/10 py-2 text-sm font-medium text-slate-300 hover:bg-white/5"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="flex-1 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            {submitting ? "提交中..." : "提交评价"}
          </button>
        </div>
      </div>
    </div>
  );
}
