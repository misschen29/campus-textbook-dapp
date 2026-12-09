import { ethers } from "ethers";
import MARKET_ABI from "../abi/TextbookMarketplace.json";
import TOKEN_ABI from "../abi/CampusToken.json";
import RECEIPT_ABI from "../abi/TextbookReceipt.json";
import { resolveDeployment } from "../config";

// 当前连接网络的 chainId，由 WalletContext 连接后通过 setActiveChainId 注入；
// 工厂据此选用本地链 / Sepolia 对应的合约地址。
let activeChainId = 31337;

export function setActiveChainId(chainId) {
  activeChainId = Number(chainId) || 31337;
}

function deployment() {
  return resolveDeployment(activeChainId);
}

/**
 * 合约工厂：只读实例用 provider（免费查询），可写实例用 signer（发起交易）
 */
export function getReadContract(provider) {
  return new ethers.Contract(deployment().market, MARKET_ABI, provider);
}

export function getWriteContract(signer) {
  return new ethers.Contract(deployment().market, MARKET_ABI, signer);
}

export function getTokenRead(provider) {
  return new ethers.Contract(deployment().token, TOKEN_ABI, provider);
}

export function getTokenWrite(signer) {
  return new ethers.Contract(deployment().token, TOKEN_ABI, signer);
}

/**
 * 读取地址当前待打包的交易序号（nonce）。
 * 连续发起多笔交易时，由调用方在此基础上手动递增并显式传入，
 * 避免 ethers 自动取号在本地链出块间隙取到重复 nonce。
 */
export async function nextNonce(provider, address) {
  return await provider.getTransactionCount(address, "pending");
}

/** 读取地址的 ETH 与 CTK 余额 */
export async function fetchBalances(provider, address) {
  const eth = await provider.getBalance(address);
  const ct = await getTokenRead(provider).balanceOf(address);
  return { eth, ct };
}

/** 加载全部教材（合约无批量查询，按自增 id 循环读取 view 方法） */
export async function fetchAllTextbooks(provider) {
  const contract = getReadContract(provider);
  const count = Number(await contract.textbookCount());
  const list = [];
  for (let i = 1; i <= count; i++) {
    list.push(await contract.textbooks(i));
  }
  return { list, count };
}

/** 加载与当前用户相关的订单（买家或卖家），最新在前 */
export async function fetchMyOrders(provider, userAddress) {
  const contract = getReadContract(provider);
  const count = Number(await contract.orderCount());
  const list = [];
  for (let i = 1; i <= count; i++) {
    const order = await contract.orders(i);
    if (
      order.buyer.toLowerCase() === userAddress.toLowerCase() ||
      order.seller.toLowerCase() === userAddress.toLowerCase()
    ) {
      list.push(order);
    }
  }
  return list.sort((a, b) => Number(b.id) - Number(a.id));
}

/** 读取某本教材的全部报价 */
export async function fetchOffers(provider, textbookId) {
  const contract = getReadContract(provider);
  return await contract.getOffersByTextbook(textbookId);
}

/** 读取某地址的信用画像 */
export async function fetchCredit(provider, address) {
  return await getReadContract(provider).getUserCredit(address);
}

/** 凭证 NFT 只读实例 */
export function getReceiptRead(provider) {
  return new ethers.Contract(deployment().receipt, RECEIPT_ABI, provider);
}

/** 读取某地址持有的成交凭证（从已完成订单反查） */
export async function fetchReceiptsOf(provider, userAddress) {
  const market = getReadContract(provider);
  const receipt = getReceiptRead(provider);
  const count = Number(await market.orderCount());
  const out = [];
  const me = userAddress.toLowerCase();
  for (let i = 1; i <= count; i++) {
    const order = await market.orders(i);
    const isBuyer = order.buyer.toLowerCase() === me;
    const isSeller = order.seller.toLowerCase() === me;
    if (!isBuyer && !isSeller) continue;
    const tokenId = Number(isBuyer ? order.receiptTokenId : order.sellerReceiptTokenId);
    if (tokenId <= 0) continue;
    const data = await receipt.receipts(tokenId);
    out.push({
      tokenId,
      order,
      data,
      role: isBuyer ? "buyer" : "seller",
      counterparty: isBuyer ? order.seller : order.buyer,
    });
  }
  return out.sort((a, b) => b.tokenId - a.tokenId);
}

/** 市场看板聚合：在售 / 成交 / 成交额 / 参与方信用与成交榜单 */
export async function fetchDashboard(provider) {
  const market = getReadContract(provider);
  const tbCount = Number(await market.textbookCount());
  const odCount = Number(await market.orderCount());

  let listed = 0;
  let completed = 0;
  let totalVolume = 0n;
  const partySet = new Set();
  const orders = [];

  for (let i = 1; i <= odCount; i++) {
    const order = await market.orders(i);
    orders.push(order);
    if (Number(order.status) === 1) {
      completed += 1;
      totalVolume += order.amount;
    }
    partySet.add(order.buyer.toLowerCase());
    partySet.add(order.seller.toLowerCase());
  }
  for (let i = 1; i <= tbCount; i++) {
    const tb = await market.textbooks(i);
    if (Number(tb.status) === 0) listed += 1;
  }

  const parties = [];
  for (const addr of partySet) {
    const credit = await market.getUserCredit(addr);
    parties.push({
      address: addr,
      deals: Number(credit.completedDeals),
      ratingCount: Number(credit.ratingCount),
      averageScore: Number(credit.averageScore) / 100,
    });
  }

  return {
    listed,
    completed,
    totalVolume,
    totalOrders: odCount,
    creditRanking: [...parties].sort((a, b) => b.averageScore - a.averageScore || b.deals - a.deals),
    dealRanking: [...parties].sort((a, b) => b.deals - a.deals || b.averageScore - a.averageScore),
  };
}
