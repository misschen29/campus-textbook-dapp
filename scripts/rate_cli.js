// 命令行直发评价（兜底，绕开前端/MetaMask 队列，覆盖卡住的同 nonce 交易）
// 用法：node scripts/rate_cli.js seller 5 "书很新，交易顺利"
require("dotenv").config();
const hre = require("hardhat");

const ADDR = "0xb27185A0adf8E1Ce91A60151dbDfd26459F19378";

async function main() {
  const score = Number(process.argv[3] || 5);
  const comment = process.argv[4] || "交易顺利";

  const pk = process.env.PRIVATE_KEY;
  if (!pk) throw new Error("未在 .env 配置 PRIVATE_KEY");

  const provider = hre.ethers.provider;
  const wallet = new hre.ethers.Wallet(pk, provider);
  const me = await wallet.getAddress();
  const c = await hre.ethers.getContractAt("TextbookMarketplace", ADDR);

  const order = await c.orders(1);
  const latestNonce = await provider.getTransactionCount(me, "latest");
  console.log("当前账户:", me);
  console.log("订单状态:", Number(order.status), "买家已评:", order.buyerRated, "卖家已评:", order.sellerRated);
  console.log("latest nonce:", latestNonce);

  // 用 latest nonce 覆盖钱包里卡住的同 nonce 交易，gas 提高以优先打包
  const gasPrice = hre.ethers.parseUnits("2", "gwei");
  const tx = await c.connect(wallet).rateCounterparty(1, score, comment, {
    nonce: latestNonce,
    gasPrice,
  });
  console.log("已发送交易:", tx.hash, " nonce:", latestNonce);
  const receipt = await tx.wait();
  console.log("已打包，区块:", receipt.blockNumber, "状态:", receipt.status === 1 ? "成功" : "失败");
}
main().catch(e => { console.error("失败:", e.shortMessage || e.message); process.exit(1); });
