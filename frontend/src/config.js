/**
 * 前端全局配置
 * ------------------------------------------------------------------
 * 本 DApp 支持两种演示模式：
 *  1. 本地链演示（现场汇报默认）：连本地 Hardhat 节点 http://127.0.0.1:8545，
 *     不依赖外网与 MetaMask，使用内置演示账户私钥直接签名，最稳。
 *  2. Sepolia 测试网实证：连 Ethereum Sepolia，查看已上链的真实交易记录。
 *
 * 合约地址 CONTRACT_ADDRESS 在本地部署后由 scripts/deploy.js 自动写回；
 * ABI 放在 src/abi/TextbookMarketplace.json（从编译产物提取）。
 */

// ---------------------------- 双网络部署地址 ----------------------------
// 本地 Hardhat 链（chainId 31337）与 Sepolia 测试网（chainId 11155111）各部署一套，
// 前端按当前连接的 chainId 自动选用对应地址。地址由 scripts/deploy.js 写入
// deployments/<network>.json，重新部署后同步到这里。

export const DEPLOYMENTS = {
  // 本地 Hardhat 节点
  31337: {
    market: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
    token: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
    receipt: "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512",
  },
  // Ethereum Sepolia 测试网实证（校内代币 CTK + 成交凭证 NFT + 市场合约）
  11155111: {
    market: "0x0A3f06Fc633Cf9a601CAd4B75a8A87edF526e37e",
    token: "0x7bb0e969448BF8B6bd8Be3163585c15394FCbb5d",
    receipt: "0x7aa2E4eEF8498C78221538853BC2898C344e50f8",
  },
};

// 默认地址（本地链，兼容旧引用）；实际选用以当前 chainId 为准
export const CONTRACT_ADDRESS = DEPLOYMENTS[31337].market;
export const TOKEN_ADDRESS = DEPLOYMENTS[31337].token;
export const RECEIPT_ADDRESS = DEPLOYMENTS[31337].receipt;

// 汇率：1 ETH 兑换的 CTK 数量（与合约 ethRate 保持一致）
export const ETH_RATE = 1000;
export const TOKEN_SYMBOL = "CTK";

/** 按 chainId 取对应网络的部署地址，未知网络回退到本地链 */
export function resolveDeployment(chainId) {
  const id = Number(chainId);
  return DEPLOYMENTS[id] || DEPLOYMENTS[31337];
}

// ---------------------------- 本地 Hardhat 节点 ----------------------------
// chainId 31337（0x7a69），与 hardhat.config.js 默认本地链一致
export const LOCAL_CHAIN = {
  chainId: "0x7a69", // 31337 的十六进制
  chainName: "Local Hardhat Node",
  nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: ["http://127.0.0.1:8545"],
  blockExplorerUrls: [],
};

// 本地演示账户（与 scripts/seed.js 一致）：
//  Hardhat 默认账户 #0 0xf39F…2266 为卖家（发布教材、处理报价、回评）
//  Hardhat 默认账户 #1 0x7099…79C8 为买家（兑币、下单、报价、评价）
// 仅用于本地测试链，私钥是 Hardhat 公开的测试助记词派生地址，无真实资产
export const LOCAL_DEMO_ACCOUNTS = [
  {
    role: "seller",
    label: "卖家（演示账户）",
    privateKey: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  },
  {
    role: "buyer",
    label: "买家（演示账户）",
    privateKey: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  },
];

// ---------------------------- Sepolia 测试网（实证） ----------------------------
export const TARGET_CHAIN = {
  chainId: "0xaa36a7", // 11155111 的十六进制
  chainName: "Ethereum Sepolia Testnet",
  nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
  rpcUrls: ["https://ethereum-sepolia-rpc.publicnode.com"],
  blockExplorerUrls: ["https://sepolia.etherscan.io"],
};

// 成色等级映射（合约 condition: 1-5）
export const CONDITION_LABELS = {
  1: "一品（明显使用痕迹）",
  2: "二品",
  3: "三品（中等）",
  4: "四品（少量笔记）",
  5: "全新",
};

// 教材状态（合约枚举 TextbookStatus: Listed=0, Sold=1, Cancelled=2）
export const TEXTBOOK_STATUS = ["在售", "已售出", "已下架"];

// 订单状态（合约枚举 OrderStatus: Created=0, Completed=1, Cancelled=2, Disputed=3）
export const ORDER_STATUS = ["待收货", "已完成", "已取消", "争议中"];

/**
 * 生成教材封面占位图（本地模拟，不依赖 IPFS/网络）
 * 用教材 id 哈希生成渐变色，保证同一本书颜色稳定，截图美观。
 */
export function getCoverGradient(id) {
  const palettes = [
    "from-indigo-500 to-purple-600",
    "from-sky-500 to-indigo-600",
    "from-emerald-500 to-teal-600",
    "from-rose-500 to-pink-600",
    "from-amber-500 to-orange-600",
    "from-fuchsia-500 to-purple-600",
    "from-cyan-500 to-blue-600",
    "from-lime-500 to-green-600",
  ];
  return palettes[Number(id) % palettes.length];
}
