import { ethers } from "ethers";

/** 地址缩写：0x1234...abcd */
export function shortAddress(addr) {
  if (!addr) return "";
  return addr.slice(0, 6) + "..." + addr.slice(-4);
}

/** wei -> 可读 ETH（保留 4 位小数） */
export function formatEth(wei) {
  return parseFloat(ethers.formatEther(wei)).toFixed(4);
}

/** 兼容旧调用：等价于 formatEth */
export function formatPrice(wei) {
  return formatEth(wei);
}

/** CTK 最小单位 -> 可读代币数量（保留 2 位小数） */
export function formatToken(amt) {
  return parseFloat(ethers.formatUnits(amt, 18)).toFixed(2);
}

/** 成色等级 -> 简短文字 */
export function conditionShort(c) {
  const map = { 1: "一品", 2: "二品", 3: "三品", 4: "四品", 5: "全新" };
  return map[Number(c)] || "未知";
}

/** 时间戳 -> 本地日期字符串 */
export function formatDate(ts) {
  const n = Number(ts);
  if (!n) return "-";
  return new Date(n * 1000).toLocaleString("zh-CN", { hour12: false });
}
