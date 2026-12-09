// SPDX-License-Identifier: MIT
/**
 * 演示数据填充脚本
 *  - localhost：发布 8 本教材，其中第 1 本走完整成交 + 双方互评闭环，其余在售
 *  - sepolia：  用部署（卖家）账户批量发布在售教材，作为测试网实证
 *
 * 运行：
 *   npx hardhat run scripts/seed.js --network localhost
 *   npx hardhat run scripts/seed.js --network sepolia
 */
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const BOOKS = [
  { title: "高等数学（第七版）", author: "同济大学", course: "MATH101", price: 12, condition: 4 },
  { title: "线性代数（第六版）", author: "同济大学", course: "MATH102", price: 9, condition: 3 },
  { title: "大学物理学", author: "张三慧", course: "PHYS101", price: 11, condition: 4 },
  { title: "概率论与数理统计", author: "盛骤", course: "STAT101", price: 10, condition: 5 },
  { title: "数据结构（C语言版）", author: "严蔚敏", course: "CS201", price: 15, condition: 3 },
  { title: "计算机组成原理", author: "唐朔飞", course: "CS202", price: 13, condition: 4 },
  { title: "操作系统概念", author: "西尔伯沙茨", course: "CS203", price: 14, condition: 2 },
  { title: "四级词汇词根+联想", author: "俞敏洪", course: "ENG101", price: 6, condition: 3 },
];

async function main() {
  const network = hre.network.name;
  const signers = await hre.ethers.getSigners();
  const deployer = signers[0];

  const recordPath = path.join(__dirname, "..", "deployments", `${network}.json`);
  if (!fs.existsSync(recordPath)) throw new Error(`缺少部署记录 ${recordPath}，请先 deploy`);
  const record = JSON.parse(fs.readFileSync(recordPath, "utf8"));

  const market = await hre.ethers.getContractAt("TextbookMarketplace", record.address);
  const token = await hre.ethers.getContractAt("CampusToken", record.token);

  const isLocal = network === "localhost" || network === "hardhat";
  const seller = deployer;
  const buyer = isLocal ? signers[1] : null;

  console.log(`网络：${network}  卖家：${seller.address}`);
  if (buyer) console.log(`买家：${buyer.address}`);

  // 1. 卖家批量发布教材
  const startCount = Number(await market.textbookCount());
  for (let i = 0; i < BOOKS.length; i++) {
    const b = BOOKS[i];
    const price = hre.ethers.parseUnits(String(b.price), 18);
    await (
      await market
        .connect(seller)
        .listTextbook(b.title, b.author, b.course, price, b.condition, `ipfs://seed-cid-${startCount + i + 1}`)
    ).wait();
    console.log(`  发布 #${startCount + i + 1} ${b.title} | ${b.course} | ${b.price} CTK`);
  }

  // 2. 本地链：第 1 本走完整成交 + 互评闭环
  if (isLocal && buyer) {
    const firstId = startCount + 1;
    // 买家兑币并授权（兑 0.1 ETH = 100 CTK，足够现场演示多笔下单/报价）
    await (await market.connect(buyer).buyTokens({ value: hre.ethers.parseEther("0.1") })).wait();
    await (await token.connect(buyer).approve(record.address, hre.ethers.MaxUint256)).wait();

    await (await market.connect(buyer).createOrder(firstId)).wait();
    console.log(`  订单 #1 已下单托管（教材 #${firstId}）`);
    await (await market.connect(buyer).confirmReceipt(firstId)).wait();
    console.log(`  订单 #1 已确认收货并结算`);

    await (await market.connect(buyer).rateCounterparty(1, 5, "书很新，笔记少，发货快")).wait();
    await (await market.connect(seller).rateCounterparty(1, 5, "买家爽快，沟通顺畅")).wait();
    console.log(`  订单 #1 双方互评完成，信用已上链累计`);

    const sc = await market.getUserCredit(seller.address);
    const bc = await market.getUserCredit(buyer.address);
    console.log(`  卖家成交 ${Number(sc.completedDeals)} 笔 / 评价 ${Number(sc.ratingCount)} 次`);
    console.log(`  买家成交 ${Number(bc.completedDeals)} 笔 / 评价 ${Number(bc.ratingCount)} 次`);
  }

  const total = Number(await market.textbookCount());
  const orders = Number(await market.orderCount());
  console.log(`\n完成：现有教材 ${total} 本，订单 ${orders} 笔 [${network}]`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
