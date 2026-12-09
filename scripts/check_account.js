require("dotenv").config();
const { ethers } = require("hardhat");

async function main() {
  const pk = process.env.PRIVATE_KEY;
  if (!pk) { console.log("NO_PRIVATE_KEY"); return; }
  const wallet = new ethers.Wallet(pk);
  console.log("地址:", wallet.address);
  const provider = ethers.getDefaultProvider("https://ethereum-sepolia-rpc.publicnode.com");
  const bal = await provider.getBalance(wallet.address);
  console.log("Sepolia 余额(ETH):", ethers.formatEther(bal));
}
main().catch(e => { console.error(e.message); process.exit(1); });
