import { useState } from "react";
import { useWallet } from "../context/WalletContext.jsx";
import { formatToken, shortAddress, conditionShort } from "../lib/format.js";
import { TEXTBOOK_STATUS, TOKEN_SYMBOL, getCoverGradient } from "../config.js";
import { isFavorite, toggleFavorite, subscribeFavorites } from "../lib/favorites.js";

/**
 * 教材卡片：展示封面、书名、价格、卖家、状态；点击进入详情；心形收藏到心愿单
 */
export default function TextbookCard({ textbook, onSelect }) {
  const { address } = useWallet();
  const id = Number(textbook.id);
  const status = Number(textbook.status);
  const isMine = address && textbook.seller.toLowerCase() === address.toLowerCase();
  const [fav, setFav] = useState(() => isFavorite(id));

  subscribeFavorites(() => setFav(isFavorite(id)));

  const onToggleFav = (e) => {
    e.stopPropagation();
    toggleFavorite(id);
    setFav(isFavorite(id));
  };

  return (
    <div
      onClick={() => onSelect?.(id)}
      className="group cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-white/5 backdrop-blur transition hover:border-indigo-400/40 hover:bg-white/[0.07]"
    >
      <div className={`relative flex h-44 items-center justify-center bg-gradient-to-br ${getCoverGradient(id)}`}>
        <span className="text-6xl font-black text-white/90 drop-shadow-lg">
          {textbook.title?.[0] || "📖"}
        </span>
        <span className="absolute left-3 top-3 rounded-md bg-black/30 px-2 py-0.5 text-xs font-medium text-white backdrop-blur">
          #{id} · {conditionShort(textbook.condition)}
        </span>
        <button
          onClick={onToggleFav}
          aria-label="收藏"
          className="absolute right-3 top-3 rounded-full bg-black/30 px-2.5 py-1 text-base backdrop-blur transition hover:bg-black/50"
        >
          {fav ? "❤️" : "🤍"}
        </button>
      </div>

      <div className="space-y-2 p-4">
        <h3 className="truncate text-base font-bold text-white">{textbook.title}</h3>
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="truncate">课程：{textbook.courseCode || "-"}</span>
        </div>
        <div className="truncate text-xs text-slate-500">
          卖家：<span className="font-mono">{shortAddress(textbook.seller)}</span>
        </div>
        <div className="flex items-end justify-between pt-1">
          <div>
            <div className="text-lg font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 to-purple-300">
              {formatToken(textbook.price)} <span className="text-xs font-medium text-slate-400">{TOKEN_SYMBOL}</span>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
              status === 0
                ? "bg-emerald-500/15 text-emerald-300"
                : status === 1
                ? "bg-amber-500/15 text-amber-300"
                : "bg-slate-500/15 text-slate-400"
            }`}
          >
            {TEXTBOOK_STATUS[status]}
          </span>
        </div>

        <div className="mt-2 w-full rounded-xl bg-white/5 py-2 text-center text-sm font-semibold text-indigo-200 group-hover:bg-indigo-500/15">
          {isMine ? "查看我的教材" : "查看详情 / 购买"}
        </div>
      </div>
    </div>
  );
}
