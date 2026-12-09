import { useEffect, useState, useCallback, useMemo } from "react";
import { useWallet } from "../context/WalletContext.jsx";
import { fetchAllTextbooks } from "../lib/contract.js";
import TextbookCard from "../components/TextbookCard.jsx";
import { getFavorites, subscribeFavorites } from "../lib/favorites.js";

/**
 * 教材市场首页：加载在售教材，支持关键词搜索、成色筛选、收藏筛选与价格排序
 */
export default function Market({ onSelect }) {
  const { provider, address, mode, isRightChain } = useWallet();
  const [textbooks, setTextbooks] = useState([]);
  const [loading, setLoading] = useState(true);

  const [keyword, setKeyword] = useState("");
  const [condition, setCondition] = useState(0);
  const [sortBy, setSortBy] = useState("latest");
  const [showFav, setShowFav] = useState(false);
  const [favIds, setFavIds] = useState(() => getFavorites());

  useEffect(() => subscribeFavorites(() => setFavIds(getFavorites())), []);

  const load = useCallback(async () => {
    if (!provider) return;
    setLoading(true);
    try {
      const { list } = await fetchAllTextbooks(provider);
      setTextbooks(list.filter((t) => Number(t.status) !== 2));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [provider]);

  useEffect(() => {
    load();
    // 节点在后台重启 / 重新灌数据后，切回标签页时自动刷新，避免停留在空列表
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    let list = textbooks.filter((t) => {
      const matchKw =
        !kw ||
        t.title.toLowerCase().includes(kw) ||
        (t.courseCode || "").toLowerCase().includes(kw) ||
        (t.author || "").toLowerCase().includes(kw);
      const matchCond = condition === 0 || Number(t.condition) === condition;
      const matchFav = !showFav || favIds.includes(Number(t.id));
      return matchKw && matchCond && matchFav;
    });
    list = [...list].sort((a, b) => {
      if (sortBy === "priceAsc") return Number(a.price) - Number(b.price);
      if (sortBy === "priceDesc") return Number(b.price) - Number(a.price);
      return Number(b.id) - Number(a.id);
    });
    return list;
  }, [textbooks, keyword, condition, sortBy, showFav, favIds]);

  const banner = !address ? (
    <div className="mb-6 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-5 text-center">
      <p className="text-sm text-indigo-200">
        🔗 点击右上角「以卖家演示 / 以买家演示」进入本地链演示，或连接 MetaMask 查看
      </p>
    </div>
  ) : !isRightChain ? (
    <div className="mb-6 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-5 text-center">
      <p className="text-sm text-amber-200">⚠ 当前网络与合约部署网络不一致，请在导航栏切换到对应网络</p>
    </div>
  ) : mode === "metamask" ? (
    <div className="mb-6 rounded-2xl border border-sky-400/30 bg-sky-500/10 p-5 text-center">
      <p className="text-sm text-sky-200">
        🌐 当前为 Sepolia 测试网实证环境（查看已上链记录）；完整的下单 → 托管 → 收货结算 → 互评闭环，请点右上角「切本地演示」用内置演示账户操作。
      </p>
    </div>
  ) : null;

  const inputCls =
    "rounded-xl border border-white/10 bg-slate-800/60 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-indigo-400";

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-extrabold text-white md:text-4xl">教材交易市场</h1>
        <p className="mt-2 text-sm text-slate-400">
          链上代币托管 · 收货后自动结算 · 信用评价上链存证不可篡改
        </p>
      </div>

      {banner}

      {/* 筛选栏 */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <input
          className={`${inputCls} flex-1 min-w-[180px]`}
          placeholder="搜索书名 / 课程代码 / 作者"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
        <select className={inputCls} value={condition} onChange={(e) => setCondition(Number(e.target.value))}>
          <option value={0} className="bg-slate-800">全部成色</option>
          <option value={1} className="bg-slate-800">一品</option>
          <option value={2} className="bg-slate-800">二品</option>
          <option value={3} className="bg-slate-800">三品</option>
          <option value={4} className="bg-slate-800">四品</option>
          <option value={5} className="bg-slate-800">全新</option>
        </select>
        <select className={inputCls} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="latest" className="bg-slate-800">最新发布</option>
          <option value="priceAsc" className="bg-slate-800">价格从低到高</option>
          <option value="priceDesc" className="bg-slate-800">价格从高到低</option>
        </select>
        <button
          onClick={() => setShowFav((v) => !v)}
          className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
            showFav
              ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
              : "border-white/10 bg-slate-800/60 text-slate-400 hover:text-white"
          }`}
        >
          {showFav ? "❤️ 仅收藏" : "🤍 收藏"}
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 py-20 text-center">
          <div className="text-5xl">📚</div>
          <p className="mt-4 text-slate-400">没有符合条件的教材，换个关键词或去发布一本吧！</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tb) => (
            <TextbookCard key={Number(tb.id)} textbook={tb} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}
