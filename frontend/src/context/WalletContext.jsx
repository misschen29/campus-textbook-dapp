import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { ethers } from "ethers";
import { TARGET_CHAIN, LOCAL_CHAIN, LOCAL_DEMO_ACCOUNTS } from "../config";
import { setActiveChainId } from "../lib/contract.js";

const WalletContext = createContext(null);

/**
 * 钱包上下文：统一管理两种连接模式
 * - 本地演示模式（mode = "local"）：直连本地 Hardhat 节点 8545，用内置演示账户
 *   私钥签名，不依赖 MetaMask 与外网，现场汇报最稳。
 * - MetaMask 模式（mode = "metamask"）：连接浏览器钱包，可用于 Sepolia 实证查看。
 *
 * 暴露：address / signer / provider / chainId / mode / localRole / connecting /
 *       connectLocal(role) / connect() / switchChain() / isRightChain
 */
export function WalletProvider({ children }) {
  const [address, setAddress] = useState(null);
  const [signer, setSigner] = useState(null);
  const [provider, setProvider] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [mode, setMode] = useState(null); // "local" | "metamask" | null
  const [localRole, setLocalRole] = useState(null);
  const [connecting, setConnecting] = useState(false);

  // ---------- MetaMask 模式 ----------
  const refresh = useCallback(async () => {
    if (!window.ethereum) return;
    try {
      const prov = new ethers.BrowserProvider(window.ethereum);
      setProvider(prov);
      const accounts = await prov.send("eth_accounts", []);
      if (accounts && accounts.length > 0) {
        const sig = await prov.getSigner();
        setAddress(await sig.getAddress());
        setSigner(sig);
      } else {
        setAddress(null);
        setSigner(null);
      }
      const net = await prov.getNetwork();
      setChainId(net.chainId);
      setActiveChainId(net.chainId);
    } catch (e) {
      console.error("refresh wallet failed", e);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // 网络切换后，通知合约工厂选用对应链上的合约地址
  useEffect(() => {
    if (chainId != null) setActiveChainId(chainId);
  }, [chainId]);

  useEffect(() => {
    if (!window.ethereum) return;
    const onAccounts = (accs) => {
      if (!accs || accs.length === 0) {
        setAddress(null);
        setSigner(null);
      } else {
        refresh();
      }
    };
    const onChain = () => refresh();
    window.ethereum.on("accountsChanged", onAccounts);
    window.ethereum.on("chainChanged", onChain);
    return () => {
      window.ethereum.removeListener("accountsChanged", onAccounts);
      window.ethereum.removeListener("chainChanged", onChain);
    };
  }, [refresh]);

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      alert("未检测到 MetaMask 插件；现场演示请直接使用下方「本地演示账户」");
      return;
    }
    setConnecting(true);
    try {
      const prov = new ethers.BrowserProvider(window.ethereum);
      await prov.send("eth_requestAccounts", []);
      setMode("metamask");
      await refresh();
    } catch (e) {
      console.error(e);
    } finally {
      setConnecting(false);
    }
  }, [refresh]);

  const switchChain = useCallback(async () => {
    if (!window.ethereum) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: TARGET_CHAIN.chainId }],
      });
    } catch (e) {
      try {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [TARGET_CHAIN],
        });
      } catch (err) {
        console.error("add chain failed", err);
      }
    }
  }, []);

  // ---------- 本地演示模式 ----------
  const connectLocal = useCallback(async (role) => {    const account = LOCAL_DEMO_ACCOUNTS.find((a) => a.role === role);
    if (!account) return;
    setConnecting(true);
    try {
      const prov = new ethers.JsonRpcProvider(LOCAL_CHAIN.rpcUrls[0]);
      const wallet = new ethers.Wallet(account.privateKey, prov);
      const net = await prov.getNetwork();
      setProvider(prov);
      setSigner(wallet);
      setAddress(await wallet.getAddress());
      setChainId(net.chainId);
      setActiveChainId(net.chainId);
      setMode("local");
      setLocalRole(role);
    } catch (e) {
      console.error("connect local failed", e);
      alert("连接本地节点失败：请先在终端运行 npx hardhat node 并部署合约");
    } finally {
      setConnecting(false);
    }
  }, []);

  // 断开当前连接，回到未选择账户状态
  const disconnect = useCallback(() => {
    setAddress(null);
    setSigner(null);
    setProvider(null);
    setChainId(null);
    setMode(null);
    setLocalRole(null);
  }, []);

  // ---------- 链校验 ----------
  const isRightChain =
    chainId != null &&
    (mode === "local"
      ? BigInt(chainId) === BigInt(LOCAL_CHAIN.chainId)
      : BigInt(chainId) === BigInt(TARGET_CHAIN.chainId));

  return (
    <WalletContext.Provider
      value={{
        address,
        signer,
        provider,
        chainId,
        mode,
        localRole,
        connecting,
        connectLocal,
        connect,
        switchChain,
        disconnect,
        isRightChain,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet 必须在 WalletProvider 内使用");
  return ctx;
}
