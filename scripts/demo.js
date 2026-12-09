// SPDX-License-Identifier: MIT
/**
 * 端到端演示脚本：在本地链上跑通完整业务闭环
 *  ETH 兑换 CTK → 卖家发布教材 → 买家代币下单托管 → 确认收货结算 → 双方互评
 * 运行：npx hardhat run scripts/demo.js --network localhost
 */
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

function fmtEth(eth) {
  return hre.ethers.formatEther(eth) + " ETH";
}
function fmtToken(amt) {
  return hre.ethers.formatUnits(amt, 18) + " CTK";
}

async function main() {
  // 与 seed.js / 前端 config 一致：#0 卖家（部署者），#1 买家
  const [seller, buyer] = await hre.ethers.getSigners();
  console.log("部署者/卖家：", seller.address);
  console.log("买家：  ", buyer.address);

  const network = hre.network.name;
  const recordPath = path.join(__dirname, "..", "deployments", `${network}.json`);
  if (!fs.existsSync(recordPath)) {
    throw new Error(`未找到部署记录 ${recordPath}，请先运行：npx hardhat run scripts/deploy.js --network ${network}`);
  }
  const record = JSON.parse(fs.readFileSync(recordPath, "utf8"));
  const market = await hre.ethers.getContractAt("TextbookMarketplace", record.address);
  const token = await hre.ethers.getContractAt("CampusToken", record.token);
  console.log("市场合约：", record.address);
  console.log("代币合约：", record.token);

  const price = hre.ethers.parseUnits("10", 18); // 售价 10 CTK

  // 0. 买家用 ETH 兑换 20 CTK（演示代币兑换）
  await market.connect(buyer).buyTokens({ value: hre.ethers.parseEther("0.02") });
  console.log("\n[0] 买家兑换 20 CTK，当前余额：", fmtToken(await token.balanceOf(buyer.address)));

  // 买家授权市场合约划扣代币
  await token.connect(buyer).approve(record.address, hre.ethers.MaxUint256);

  // 1. 卖家发布教材
  await market
    .connect(seller)
    .listTextbook("高等数学（第七版）", "同济大学", "MATH101", price, 4, "ipfs://demo-metadata-cid");
  const tb = await market.textbooks(1);
  console.log("\n[1] 教材已发布：", tb.title, "| 课程", tb.courseCode, "| 价格", fmtToken(tb.price));

  // 2. 买家下单，代币托管进合约
  await market.connect(buyer).createOrder(1);
  const order = await market.orders(1);
  console.log("[2] 订单已创建，状态=待收货，托管金额", fmtToken(order.amount), "（代币暂存合约，未打给卖家）");

  // 3. 买家确认收货，合约结算给卖家
  await market.connect(buyer).confirmReceipt(1);
  const orderAfter = await market.orders(1);
  console.log("[3] 已确认收货并结算，订单状态=已完成");
  console.log("    卖家代币余额：", fmtToken(await token.balanceOf(seller.address)));
  console.log("    买家代币余额：", fmtToken(await token.balanceOf(buyer.address)));

  // 4. 买卖双方互评
  await market.connect(buyer).rateCounterparty(1, 5, "书很新，交易顺利");
  await market.connect(seller).rateCounterparty(1, 5, "买家爽快，沟通顺畅");
  const fullyRated = await market.isOrderFullyRated(1);
  const sellerCredit = await market.getUserCredit(seller.address);
  const buyerCredit = await market.getUserCredit(buyer.address);

  console.log("[4] 双方互评完成，订单闭环 =", fullyRated);
  console.log("    卖家信用：平均分", Number(sellerCredit.averageScore) / 100,
    "| 被评次数", Number(sellerCredit.ratingCount), "| 成交数", Number(sellerCredit.completedDeals));
  console.log("    买家信用：平均分", Number(buyerCredit.averageScore) / 100,
    "| 被评次数", Number(buyerCredit.ratingCount), "| 成交数", Number(buyerCredit.completedDeals));

  const ratings = await market.getOrderRatings(1);
  console.log("\n[评价存证] 买家评卖家：", Number(ratings[0].score), "分，", ratings[0].comment);
  console.log("[评价存证] 卖家评买家：", Number(ratings[1].score), "分，", ratings[1].comment);
}

main().catch((e) => { console.error(e); process.exit(1); });
