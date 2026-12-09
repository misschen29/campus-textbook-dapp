// SPDX-License-Identifier: MIT
/**
 * 合约部署脚本（本地 Hardhat 节点 / Sepolia 通用）
 *
 * 用法：
 *   本地链：先 `npx hardhat node`，再 `npx hardhat run scripts/deploy.js --network localhost`
 *   Sepolia：在 .env 配置 PRIVATE_KEY 与 SEPOLIA_RPC_URL，再 `--network sepolia`
 *
 * 部署顺序：
 *   1. CampusToken（校内代币 CTK），初始铸造 1,000,000 CTK 给部署者
 *   2. TextbookMarketplace（市场合约），传入代币地址与汇率
 *   3. 向市场合约注入代币储备；本地链另注 ETH 作为赎回储备
 *   4. 地址写入 deployments/<network>.json，并回写 frontend/src/config.js
 */
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

// 汇率：1 ETH 兑换 1000 CTK
const ETH_RATE = 1000;
const INITIAL_SUPPLY = hre.ethers.parseUnits("1000000", 18);
const TOKEN_RESERVE = hre.ethers.parseUnits("500000", 18);

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("部署者地址：", deployer.address);

  // 1. 部署代币合约
  const Token = await hre.ethers.getContractFactory("CampusToken");
  const token = await Token.deploy(deployer.address, INITIAL_SUPPLY);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("CampusToken 已部署：", tokenAddress);

  // 2. 部署成交凭证 NFT 合约（minter 先占位，市场合约部署后再授权）
  const Receipt = await hre.ethers.getContractFactory("TextbookReceipt");
  const receipt = await Receipt.deploy(deployer.address, deployer.address);
  await receipt.waitForDeployment();
  const receiptAddress = await receipt.getAddress();
  console.log("TextbookReceipt 已部署：", receiptAddress);

  // 3. 部署市场合约，传入代币、凭证地址与汇率
  const Market = await hre.ethers.getContractFactory("TextbookMarketplace");
  const marketplace = await Market.deploy(deployer.address, tokenAddress, receiptAddress, ETH_RATE);
  await marketplace.waitForDeployment();
  const marketAddress = await marketplace.getAddress();
  console.log("TextbookMarketplace 已部署：", marketAddress);

  // 把铸造权限授权给市场合约
  await receipt.setMinter(marketAddress);
  console.log("已将凭证铸造权限授权给市场合约");

  const network = hre.network.name;
  const chainId = Number((await hre.ethers.provider.getNetwork()).chainId);

  // 4. 注入代币储备到市场合约
  await token.transfer(marketAddress, TOKEN_RESERVE);
  console.log("已向市场合约注入代币储备：500,000 CTK");

  // 本地测试链注 ETH 作为赎回储备；公共测试网由买币累积，不强制注资
  if (network === "localhost" || network === "hardhat") {
    await deployer.sendTransaction({
      to: marketAddress,
      value: hre.ethers.parseEther("10"),
    });
    console.log("本地链已注入 ETH 赎回储备：10 ETH");
  }

  // 4. 写入部署记录
  const deployDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(deployDir, { recursive: true });
  const deployRecord = {
    network,
    chainId,
    address: marketAddress,
    token: tokenAddress,
    receipt: receiptAddress,
    rate: ETH_RATE,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
  };
  fs.writeFileSync(
    path.join(deployDir, `${network}.json`),
    JSON.stringify(deployRecord, null, 2)
  );

  // 5. 自动回写前端配置（默认常量 + DEPLOYMENTS 双网络段）
  const configPath = path.join(__dirname, "..", "frontend", "src", "config.js");
  if (fs.existsSync(configPath)) {
    let cfg = fs.readFileSync(configPath, "utf8");
    cfg = cfg.replace(
      /export const CONTRACT_ADDRESS = "0x[a-fA-F0-9]{40}";/,
      `export const CONTRACT_ADDRESS = "${marketAddress}";`
    );
    cfg = cfg.replace(
      /export const TOKEN_ADDRESS = "0x[a-fA-F0-9]{40}";/,
      `export const TOKEN_ADDRESS = "${tokenAddress}";`
    );
    cfg = cfg.replace(
      /export const RECEIPT_ADDRESS = "0x[a-fA-F0-9]{40}";/,
      `export const RECEIPT_ADDRESS = "${receiptAddress}";`
    );
    // 同步 DEPLOYMENTS 中当前 chainId 对应的 market / token / receipt 地址
    const chainKey = String(chainId);
    const blockRe = new RegExp(
      `(${chainKey}:\\s*\\{[\\s\\S]*?market:\\s*)"0x[a-fA-F0-9]{40}"(\\s*,\\s*token:\\s*)"0x[a-fA-F0-9]{40}"(\\s*,\\s*receipt:\\s*)"0x[a-fA-F0-9]{40}"`
    );
    if (blockRe.test(cfg)) {
      cfg = cfg.replace(blockRe, `$1"${marketAddress}"$2"${tokenAddress}"$3"${receiptAddress}"`);
    }
    fs.writeFileSync(configPath, cfg);
    console.log("合约地址 / 代币地址 / 凭证地址已自动写回 frontend/src/config.js");
  } else {
    console.warn("未找到前端 config.js，请手动填入上述地址");
  }

  console.log(`\n部署完成 [${network}] chainId: ${chainId}`);
  console.log("  市场合约：", marketAddress);
  console.log("  代币合约：", tokenAddress);
  console.log("  凭证合约：", receiptAddress);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
