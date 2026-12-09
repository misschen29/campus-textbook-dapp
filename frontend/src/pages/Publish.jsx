import { useState } from "react";
import { ethers } from "ethers";
import { useWallet } from "../context/WalletContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { getWriteContract } from "../lib/contract.js";
import { explainError } from "../lib/errors.js";
import { CONDITION_LABELS } from "../config.js";

/**
 * 发布教材页：填写表单后调用合约 listTextbook 上链
 * （本地模拟阶段 metadataCID 用占位字符串，真实场景应上传 IPFS 后填 CID）
 */
export default function Publish({ onPublished }) {
  const { signer, address, isRightChain } = useWallet();
  const showToast = useToast();

  const [form, setForm] = useState({
    title: "",
    author: "",
    courseCode: "",
    price: "",
    condition: 4,
    metadataCID: "local-mock-cid", // 本地模拟占位
  });
  const [submitting, setSubmitting] = useState(false);

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!signer) return showToast("请先选择演示账户或连接钱包", "error");
    if (!isRightChain) return showToast("当前网络与合约部署网络不一致，请检查网络", "error");
    if (!form.title || !form.price) return showToast("请填写书名和价格", "error");

    setSubmitting(true);
    try {
      const contract = getWriteContract(signer);
      const priceWei = ethers.parseUnits(form.price, 18);
      showToast("正在发布教材上链，请在钱包确认...", "info");
      const tx = await contract.listTextbook(
        form.title,
        form.author,
        form.courseCode,
        priceWei,
        form.condition,
        form.metadataCID
      );
      await tx.wait();
      showToast("教材发布成功！", "success");
      // 重置表单
      setForm({ title: "", author: "", courseCode: "", price: "", condition: 4, metadataCID: "local-mock-cid" });
      onPublished?.();
    } catch (e) {
      console.error(e);
      showToast(explainError(e), "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (!address) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="text-5xl">🔐</div>
        <p className="mt-4 text-slate-400">请先在右上角选择演示账户或连接钱包再发布教材</p>
      </div>
    );
  }

  const inputCls =
    "w-full rounded-xl border border-white/10 bg-slate-800/60 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400 transition";
  const labelCls = "mb-1.5 block text-xs font-medium text-slate-300";

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-extrabold text-white">发布教材</h1>
        <p className="mt-2 text-sm text-slate-400">填写信息后上链发布，元数据 CID 上链存证</p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur"
      >
        <div>
          <label className={labelCls}>书名 *</label>
          <input
            className={inputCls}
            placeholder="如：高等数学（第七版）"
            value={form.title}
            onChange={(e) => update("title", e.target.value)}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>作者</label>
            <input
              className={inputCls}
              placeholder="如：同济大学"
              value={form.author}
              onChange={(e) => update("author", e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>课程代码</label>
            <input
              className={inputCls}
              placeholder="如：MATH101"
              value={form.courseCode}
              onChange={(e) => update("courseCode", e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>售价 ({ "CTK" }) *</label>
            <input
              type="number"
              step="1"
              min="1"
              className={inputCls}
              placeholder="如：10"
              value={form.price}
              onChange={(e) => update("price", e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls}>成色</label>
            <select
              className={inputCls}
              value={form.condition}
              onChange={(e) => update("condition", Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5].map((c) => (
                <option key={c} value={c} className="bg-slate-800">
                  {c} - {CONDITION_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>元数据 CID（本地模拟可留默认）</label>
          <input
            className={inputCls}
            value={form.metadataCID}
            onChange={(e) => update("metadataCID", e.target.value)}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            真实场景应将图片+详情上传 IPFS 后填入返回的 CID；链上仅存哈希，不可篡改。
          </p>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition hover:opacity-90 disabled:opacity-60"
        >
          {submitting ? "发布中..." : "发布教材（上链）"}
        </button>
      </form>
    </div>
  );
}
