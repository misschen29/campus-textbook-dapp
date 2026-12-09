/**
 * 端到端验证脚本（复用前端同源 ABI，连本地 Hardhat 节点）
 * 作用：在浏览器之外，用与前端完全一致的 ABI JSON + ethers 走完整业务闭环，
 *      校验合约行为、ABI 解码字段名与前端读取一致。
 * 运行：npx hardhat run scripts/verify_e2e.js --network localhost
 *
 * 流程：ETH 兑 CTK → 卖家发布 → 买家授权下单托管 → 确认收货结算 → 双方互评 →
 *      买家报价 → 卖家接受成交；每步回读链上结构化数据并断言。
 */
const fs = require("fs");
const path = require("path");
const { ethers } = require("hardhat");

async function main() {
  const deployDir = path.join(__dirname, "..", "deployments", "localhost.json");
  const deploy = JSON.parse(fs.readFileSync(deployDir, "utf8"));
  const MARKET = deploy.address;
  const TOKEN = deploy.token;

  const marketAbi = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "..", "frontend", "src", "abi", "TextbookMarketplace.json"),
      "utf8"
    )
  );
  const tokenAbi = JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "..", "frontend", "src", "abi", "CampusToken.json"),
      "utf8"
    )
  );

  const provider = ethers.provider;
  // 本地演示账户：#0 卖家，#1 买家（与前端 config、seed.js 一致）
  const seller = new ethers.Wallet(
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
    provider
  );
  const buyer = new ethers.Wallet(
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
    provider
  );

  const market = new ethers.Contract(MARKET, marketAbi, buyer);
  const token = new ethers.Contract(TOKEN, tokenAbi, buyer);

  const ct = (v) => ethers.parseUnits(String(v), 18);
  const show = (v) => ethers.formatUnits(v, 18);

  console.log("市场合约：", MARKET);
  console.log("代币合约：", TOKEN);
  console.log("卖家：", seller.address);
  console.log("买家：", buyer.address);

  // 1. 买家 ETH 兑 CTK
  const ctBefore = await token.balanceOf(buyer.address);
  await (await market.connect(buyer).buyTokens({ value: ethers.parseEther("0.01") })).wait();
  const ctAfter = await token.balanceOf(buyer.address);
  console.log(`\n[1] 兑币：买家 CTK ${show(ctBefore)} → ${show(ctAfter)}（+10 CTK）`);
  if (Number(ctAfter - ctBefore) !== Number(ct("10"))) throw new Error("兑币数量不符");

  // 2. 卖家发布第一本教材，售价 10 CTK
  await (await market.connect(seller).listTextbook(
    "线性代数（第六版）", "同济", "MATH102", ct("10"), 4, "QmVerifyCID001"
  )).wait();
  const id1 = Number(await market.textbookCount());
  const tb1 = await market.textbooks(id1);
  console.log(`[2] 发布教材 #${id1}：${tb1.title}，价格 ${show(tb1.price)} CTK，状态 ${Number(tb1.status)}`);
  if (Number(tb1.status) !== 0) throw new Error("新发布教材应为在售");

  // 3. 买家授权并下单托管
  await (await token.connect(buyer).approve(MARKET, ethers.MaxUint256)).wait();
  await (await market.connect(buyer).createOrder(id1)).wait();
  const order1 = await market.orders(1); // 本地链已有历史订单，取最新订单
  const orderCount = Number(await market.orderCount());
  const latestOrder = await market.orders(orderCount);
  console.log(`[3] 下单：订单 #${orderCount}，金额 ${show(latestOrder.amount)} CTK，状态 ${Number(latestOrder.status)}，买家=${latestOrder.buyer.slice(0, 10)}`);
  if (Number(latestOrder.status) !== 0) throw new Error("下单后应为已创建");

  // 4. 买家确认收货结算
  await (await market.connect(buyer).confirmReceipt(orderCount)).wait();
  const orderDone = await market.orders(orderCount);
  console.log(`[4] 确认收货：订单状态 ${Number(orderDone.status)}（已完成）`);
  if (Number(orderDone.status) !== 1) throw new Error("结算后订单应为已完成");

  // 5. 双方互评
  await (await market.connect(buyer).rateCounterparty(orderCount, 5, "书很新，发货快")).wait();
  await (await market.connect(seller).rateCounterparty(orderCount, 5, "买家爽快")).wait();
  const buyerCredit = await market.getUserCredit(buyer.address);
  const sellerCredit = await market.getUserCredit(seller.address);
  console.log(`[5] 互评闭环：买家成交 ${Number(buyerCredit.completedDeals)} 笔 / 评价 ${Number(buyerCredit.ratingCount)} 次；卖家成交 ${Number(sellerCredit.completedDeals)} 笔 / 评价 ${Number(sellerCredit.ratingCount)} 次`);
  if (!(await market.isOrderFullyRated(orderCount))) throw new Error("订单应双方已评");

  // 6. 卖家发布第二本，买家报价 7 CTK，卖家接受成交
  await (await market.connect(seller).listTextbook(
    "大学物理", "张三慧", "PHYS101", ct("8"), 3, "QmVerifyCID002"
  )).wait();
  const id2 = Number(await market.textbookCount());
  await (await market.connect(buyer).makeOffer(id2, ct("7"))).wait();
  const offers = await market.getOffersByTextbook(id2);
  const offer = offers[offers.length - 1];
  console.log(`[6] 报价：教材 #${id2} 报价 ${show(offer.amount)} CTK，状态 ${Number(offer.status)}`);
  await (await market.connect(seller).acceptOffer(Number(offer.id))).wait();
  const offerOrderCount = Number(await market.orderCount());
  const offerOrder = await market.orders(offerOrderCount);
  console.log(`    接受报价成交：订单 #${offerOrderCount}，金额 ${show(offerOrder.amount)} CTK`);
  if (Number(offerOrder.amount) !== Number(ct("7"))) throw new Error("报价成交金额应等于报价");

  console.log("\n✅ 端到端闭环全部通过：兑币 / 发布 / 托管 / 结算 / 互评 / 报价成交，ABI 解码字段与前端读取一致。");
}

main().catch((e) => {
  console.error("❌ 验证失败：", e);
  process.exit(1);
});
