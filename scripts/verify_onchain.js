require("dotenv").config();
const hre = require("hardhat");

async function main() {
  const addr = "0xb27185A0adf8E1Ce91A60151dbDfd26459F19378";
  const c = await hre.ethers.getContractAt("TextbookMarketplace", addr);
  const tc = await c.textbookCount();
  const oc = await c.orderCount();
  console.log("合约地址:", addr);
  console.log("教材总数:", Number(tc), " 订单总数:", Number(oc));
  console.log("链上读取正常");
}
main().catch(e => { console.error(e.message); process.exit(1); });
