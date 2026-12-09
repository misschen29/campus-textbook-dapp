// SPDX-License-Identifier: MIT
/**
 * Sepolia 收尾脚本（一次性补跑）
 * 背景：三合约已部署、minter 已授权，但注入代币储备那一笔交易因 RPC
 *       交易定价问题失败。本脚本核查并补齐市场代币储备，然后把新地址
 *       写入 deployments/sepolia.json 并回写前端 config.js 的 Sepolia 段。
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");

const RPC = process.env.SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com";
const PRIVATE_KEY = process.env.PRIVATE_KEY;

// 本次已上链的三合约地址
const TOKEN = "0x7bb0e969448BF8B6bd8Be3163585c15394FCbb5d";
const RECEIPT = "0x7aa2E4eEF8498C78221538853BC2898C344e50f8";
const MARKET = "0x0A3f06Fc633Cf9a601CAd4B75a8A87edF526e37e";
const RESERVE = ethers.parseUnits("500000", 18);
const RATE = 1000;

async function main() {
  if (!PRIVATE_KEY) throw new Error("缺少 PRIVATE_KEY，请在 .env 配置");
  const provider = new ethers.JsonRpcProvider(RPC);
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider);

  const tokenAbi = require("../frontend/src/abi/CampusToken.json").abi ||
    require("../frontend/src/abi/CampusToken.json");
  const token = new ethers.Contract(TOKEN, tokenAbi, wallet);

  // 1. 补齐市场代币储备（已注入则跳过）
  const before = await token.balanceOf(MARKET);
  console.log("注入前市场 CTK 储备：", ethers.formatUnits(before, 18));
  if (before < RESERVE) {
    const tx = await token.transfer(MARKET, RESERVE, {
      gasPrice: ethers.getBigInt(2_000_000_000), // 2 gwei，规避 RPC 低价替换问题
    });
    console.log("储备转账已提交：", tx.hash);
    await tx.wait();
    console.log("储备转账已确认");
  } else {
    console.log("储备已充足，跳过转账");
  }
  const after = await token.balanceOf(MARKET);
  console.log("注入后市场 CTK 储备：", ethers.formatUnits(after, 18));

  // 2. 写部署记录
  const deployDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(deployDir, { recursive: true });
  const record = {
    network: "sepolia",
    chainId: 11155111,
    address: MARKET,
    token: TOKEN,
    receipt: RECEIPT,
    rate: RATE,
    deployer: wallet.address,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(deployDir, "sepolia.json"),
    JSON.stringify(record, null, 2)
  );
  console.log("已更新 deployments/sepolia.json");

  // 3. 回写前端 config.js 的 Sepolia 段（不动本地默认常量）
  const configPath = path.join(__dirname, "..", "frontend", "src", "config.js");
  let cfg = fs.readFileSync(configPath, "utf8");
  const blockRe = /(11155111:\s*\{[\s\S]*?market:\s*)"0x[a-fA-F0-9]{40}"(\s*,\s*token:\s*)"0x[a-fA-F0-9]{40}"(\s*,\s*receipt:\s*)"0x[a-fA-F0-9]{40}"/;
  if (blockRe.test(cfg)) {
    cfg = cfg.replace(
      blockRe,
      `$1"${MARKET}"$2"${TOKEN}"$3"${RECEIPT}"`
    );
    fs.writeFileSync(configPath, cfg);
    console.log("已回写 frontend/src/config.js 的 Sepolia 地址");
  } else {
    console.warn("未匹配到 config.js 的 Sepolia 段，请手动填入");
  }

  console.log("\nSepolia 部署完成：");
  console.log("  市场合约：", MARKET);
  console.log("  代币合约：", TOKEN);
  console.log("  凭证合约：", RECEIPT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
