require("dotenv").config();
const hre = require("hardhat");

async function main() {
  const addr = "0xb27185A0adf8E1Ce91A60151dbDfd26459F19378";
  const c = await hre.ethers.getContractAt("TextbookMarketplace", addr);
  const order = await c.orders(1);
  console.log("订单#1 状态:", Number(order.status));
  console.log("买家:", order.buyer);
  console.log("卖家:", order.seller);
  console.log("买家已评价:", order.buyerRated, " 卖家已评价:", order.sellerRated);

  const buyer = order.buyer, seller = order.seller;
  const bc = await c.getUserCredit(buyer);
  const sc = await c.getUserCredit(seller);
  console.log("买家信用 次数/成交:", Number(bc.ratingCount), Number(bc.completedDeals));
  console.log("卖家信用 次数/成交:", Number(sc.ratingCount), Number(sc.completedDeals));

  const provider = hre.ethers.provider;
  console.log("买家 nonce:", await provider.getTransactionCount(buyer, "latest"));
  console.log("卖家 nonce:", await provider.getTransactionCount(seller, "latest"));
  console.log("当前区块:", await provider.getBlockNumber());
}
main().catch(e => { console.error(e.message); process.exit(1); });
