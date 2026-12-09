import { ethers } from "ethers";

/**
 * 链上交易错误中文化工具
 * ------------------------------------------------------------------
 * 合约回滚分两类：
 *  1. require("...") 字符串原因（ethers 有时解析到 e.reason）
 *  2. OpenZeppelin 自定义错误（如 ERC20InsufficientBalance），
 *     前端 ABI 未包含错误片段时会显示 "unknown custom error"，
 *     这里按错误选择器（data 前 4 字节）匹配成中文提示。
 */

// OZ / 本合约用到的自定义错误：错误签名 -> 中文提示
const CUSTOM_ERRORS = {
  "ERC20InsufficientBalance(address,uint256,uint256)":
    "代币余额不足，无法完成支付，请先到「钱包资产」兑换代币",
  "ERC20InsufficientAllowance(address,uint256,uint256)":
    "代币授权额度不足，请先授权市场合约划扣代币",
  "ERC20InvalidSender(address)": "转账发起地址无效",
  "ERC20InvalidReceiver(address)": "接收地址无效",
  "OwnableUnauthorizedAccount(address)": "权限不足，仅管理员可操作",
};

// 选择器前缀（0xXXXXXXXX）-> 中文提示
const SELECTOR_MAP = {};
for (const [sig, msg] of Object.entries(CUSTOM_ERRORS)) {
  SELECTOR_MAP[ethers.id(sig).slice(0, 10)] = msg;
}

// require 英文原因串 -> 中文提示
const REASON_MAP = {
  "Cannot buy your own textbook": "不能购买自己发布的教材",
  "Cannot offer on your own textbook": "不能对自己发布的教材发起报价",
  "Not the seller": "只有该教材的卖家可以进行此操作",
  "Not the offer buyer": "只有报价发起者可以撤回报价",
  "Only buyer can confirm": "只有买家可以确认收货",
  "Only buyer can cancel": "只有买家可以取消订单",
  "Textbook not listed": "该教材已下架或已售出，无法操作",
  "Textbook not available": "该教材当前不可购买",
  "Textbook does not exist": "教材不存在",
  "Order does not exist": "订单不存在",
  "Order not in created status": "订单当前状态不能确认收货",
  "Order cannot be cancelled": "订单当前状态不能取消",
  "Order cannot be disputed": "订单当前状态不能发起争议",
  "Order not in dispute": "该订单不在争议处理中",
  "Settle window not expired": "尚未超过自动结算时限，暂不能触发超时结算",
  "Dispute reason required": "请填写争议说明",
  "Order not completed yet": "订单尚未完成，暂时不能评价",
  "Buyer already rated": "你已经评价过该订单，请勿重复评价",
  "Seller already rated": "卖家已经评价过该订单",
  "Not a party to this order": "你不是该订单的参与方，无权操作",
  "Offer not exist": "报价不存在",
  "Offer not active": "该报价已被接受、拒绝或撤回",
  "Token reserve insufficient": "平台代币储备不足，暂无法兑换",
  "ETH reserve insufficient": "平台 ETH 赎回储备不足，暂无法赎回",
  "Token payment failed": "代币支付失败，请检查余额与授权",
  "Token transfer failed": "代币划转失败，请检查余额与授权",
  "Offer token transfer failed": "报价代币划转失败，请检查余额与授权",
  "Payout transfer failed": "资金结算失败",
  "Refund transfer failed": "资金退款失败",
  "ETH refund failed": "ETH 退回失败",
  "No ETH sent": "未发送 ETH，无法兑换",
  "Amount too small": "兑换金额过小",
  "Redeem amount too small": "赎回金额过小",
  "Amount must be greater than zero": "金额必须大于 0",
  "Offer amount must be greater than zero": "报价金额必须大于 0",
  "Price must be greater than zero": "价格必须大于 0",
  "Condition must be 1-5": "成色等级需在 1-5 之间",
  "Metadata CID is required": "缺少教材元数据标识",
  "Score must be 1-5": "评分需在 1-5 分之间",
};

function extractData(e) {
  return (
    e?.data ||
    e?.error?.data ||
    e?.info?.error?.data ||
    e?.info?.error?.originalError?.data ||
    null
  );
}

/**
 * 把链上回滚错误翻译成可读中文
 * @param {any} e 捕获到的异常
 * @returns {string} 中文错误提示
 */
export function explainError(e) {
  if (!e) return "操作失败，请重试";

  // ethers 解析出的自定义错误名
  if (e.errorName && CUSTOM_ERRORS[Object.keys(CUSTOM_ERRORS).find((k) => k.startsWith(e.errorName + "("))]) {
    const sig = Object.keys(CUSTOM_ERRORS).find((k) => k.startsWith(e.errorName + "("));
    return CUSTOM_ERRORS[sig];
  }

  // require 字符串原因
  const reason = e.reason || e.error?.reason || e.info?.error?.reason;
  if (reason) return REASON_MAP[reason] || reason;

  // nonce 冲突：交易序号与链上计数不一致（多笔连续交易或节点重置后常见）
  const rawMsg = `${e.code || ""} ${e.shortMessage || ""} ${e.message || ""}`;
  if (e.code === "NONCE_EXPIRED" || /nonce/i.test(rawMsg)) {
    return "交易序号与链上状态冲突，请刷新页面后重试";
  }

  // 按选择器匹配 OZ 自定义错误
  const data = extractData(e);
  if (typeof data === "string" && data.startsWith("0x") && data.length >= 10) {
    const bySelector = SELECTOR_MAP[data.slice(0, 10)];
    if (bySelector) return bySelector;
  }

  // 其余可读消息，过滤掉无意义的 unknown custom error
  const sm = e.shortMessage || e.message || "";
  if (sm && !/unknown custom error|execution reverted \(no data/i.test(sm)) {
    return sm;
  }

  return "交易被链上回滚：可能是代币余额不足、未授权划扣、身份权限不匹配，或教材/订单已变更，请检查后重试";
}
