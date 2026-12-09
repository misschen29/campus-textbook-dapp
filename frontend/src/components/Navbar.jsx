import { useWallet } from "../context/WalletContext.jsx";
import { shortAddress } from "../lib/format.js";

/**
 * 顶部导航栏
 * - 左侧：Logo + 标题
 * - 中间：三个页面切换
 * - 右侧：本地演示账户（卖家/买家）直连，或连接 MetaMask；连接后显示地址与角色
 */
export default function Navbar({ currentPage, onNavigate }) {
  const {
    address,
    connecting,
    mode,
    localRole,
    connectLocal,
    connect,
    switchChain,
    disconnect,
    isRightChain,
  } = useWallet();

  const navItems = [
    { key: "market", label: "教材市场" },
    { key: "dashboard", label: "市场看板" },
    { key: "publish", label: "发布教材" },
    { key: "orders", label: "我的订单" },
    { key: "wallet", label: "钱包资产" },
    { key: "receipts", label: "成交凭证" },
    { key: "credit", label: "我的信用" },
  ];

  const roleLabel =
    mode === "local" ? (localRole === "seller" ? "卖家" : "买家") : "钱包";
  const chainLabel = mode === "local" ? "本地链" : "Sepolia";

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 text-lg font-bold shadow-lg">
            📚
          </div>
          <div className="leading-tight">
            <div className="text-sm font-bold text-white">校园教材 DApp</div>
            <div className="text-[10px] text-slate-400">链上交易 · 信用存证</div>
          </div>
        </div>

        {/* 导航 */}
        <nav className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                currentPage === item.key
                  ? "bg-white/10 text-white"
                  : "text-slate-400 hover:bg-white/5 hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* 右侧：连接区 */}
        <div className="flex items-center gap-2">
          {!address ? (
            <>
              <button
                onClick={() => connectLocal("seller")}
                disabled={connecting}
                className="rounded-xl border border-indigo-400/40 bg-indigo-500/10 px-3 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/20 disabled:opacity-60"
              >
                以卖家演示
              </button>
              <button
                onClick={() => connectLocal("buyer")}
                disabled={connecting}
                className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-60"
              >
                以买家演示
              </button>
              <button
                onClick={connect}
                disabled={connecting}
                className="rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:opacity-90 disabled:opacity-60"
              >
                {connecting ? "连接中..." : "MetaMask"}
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              {mode === "local" && (
                <>
                  <button
                    onClick={() => connectLocal("seller")}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      localRole === "seller"
                        ? "bg-indigo-500/20 text-indigo-200"
                        : "text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    卖家
                  </button>
                  <button
                    onClick={() => connectLocal("buyer")}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      localRole === "buyer"
                        ? "bg-emerald-500/20 text-emerald-200"
                        : "text-slate-400 hover:bg-white/5"
                    }`}
                  >
                    买家
                  </button>
                </>
              )}
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="text-xs text-emerald-300">{roleLabel} · {chainLabel}</span>
                <span className="font-mono text-sm text-emerald-200">
                  {shortAddress(address)}
                </span>
              </div>
              {mode === "metamask" && (
                <button
                  onClick={() => connectLocal("buyer")}
                  className="rounded-lg border border-indigo-400/40 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/20"
                >
                  切本地演示
                </button>
              )}
              <button
                onClick={disconnect}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-400 hover:bg-white/10 hover:text-white"
              >
                断开
              </button>
            </div>
          )}

          {address && mode === "metamask" && !isRightChain && (
            <button
              onClick={switchChain}
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
            >
              ⚠ 切换到 Sepolia
            </button>
          )}
        </div>
      </div>

      {/* 移动端导航 */}
      <nav className="flex items-center gap-1 border-t border-white/5 px-4 py-2 md:hidden">
        {navItems.map((item) => (
          <button
            key={item.key}
            onClick={() => onNavigate(item.key)}
            className="flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition text-slate-400 hover:text-white"
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );
}
