import { useState } from "react";
import Navbar from "./components/Navbar.jsx";
import Market from "./pages/Market.jsx";
import Publish from "./pages/Publish.jsx";
import MyOrders from "./pages/MyOrders.jsx";
import Wallet from "./pages/Wallet.jsx";
import Credit from "./pages/Credit.jsx";
import Detail from "./pages/Detail.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import SellerProfile from "./pages/SellerProfile.jsx";
import Receipts from "./pages/Receipts.jsx";

/**
 * App 根组件：state 切换页面（轻量，无需路由依赖）
 */
export default function App() {
  const [page, setPage] = useState("market");
  const [selectedId, setSelectedId] = useState(null);
  const [selectedSeller, setSelectedSeller] = useState(null);

  const openDetail = (id) => {
    setSelectedId(id);
    setPage("detail");
  };

  const openSeller = (address) => {
    setSelectedSeller(address);
    setPage("seller");
  };

  const navigate = (key) => {
    setPage(key);
    if (key !== "detail") setSelectedId(null);
    if (key !== "seller") setSelectedSeller(null);
  };

  return (
    <div className="min-h-screen">
      <Navbar currentPage={page} onNavigate={navigate} />
      <main>
        {page === "market" && <Market onSelect={openDetail} />}
        {page === "dashboard" && <Dashboard />}
        {page === "publish" && <Publish onPublished={() => setPage("market")} />}
        {page === "orders" && <MyOrders />}
        {page === "wallet" && <Wallet />}
        {page === "credit" && <Credit />}
        {page === "receipts" && <Receipts />}
        {page === "seller" && (
          <SellerProfile
            sellerAddress={selectedSeller}
            onSelect={openDetail}
            onBack={() => setPage("market")}
          />
        )}
        {page === "detail" && (
          <Detail
            textbookId={selectedId}
            onBack={() => setPage("market")}
            onRefresh={() => {}}
            onOpenSeller={openSeller}
          />
        )}
      </main>
      <footer className="border-t border-white/5 py-6 text-center text-xs text-slate-600">
        校园二手教材交易与信用评价 DApp · 本地链演示 / Sepolia 实证 · 智能合约上链存证
      </footer>
    </div>
  );
}
