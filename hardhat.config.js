require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const { PRIVATE_KEY, SEPOLIA_RPC_URL, AMOY_RPC_URL } = process.env;

/**
 * Hardhat 配置
 * - 默认编译 Solidity 0.8.20，开启优化器
 * - hardhat 网络：本地测试链（hardhat test / npx hardhat node 默认使用）
 * - sepolia 网络：Ethereum Sepolia 测试网，需在 .env 配置 PRIVATE_KEY
 * - amoy 网络：Polygon Amoy 测试网（备选）
 */
module.exports = {
  solidity: {
    version: "0.8.26",
    settings: {
      evmVersion: "cancun",
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hardhat: {},
    localhost: {
      url: "http://127.0.0.1:8545",
      chainId: 31337,
    },
    sepolia: {
      url: SEPOLIA_RPC_URL || "https://ethereum-sepolia-rpc.publicnode.com",
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
      chainId: 11155111,
    },
    amoy: {
      url: AMOY_RPC_URL || "https://rpc-amoy.polygon.technology",
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
      chainId: 80002,
    },
  },
};
