# -*- coding: utf-8 -*-
import json, os

base = r"D:\qukuailian\区块链技术与应用实验：区块链创新创业2\campus-textbook-dapp"
art = os.path.join(base, "artifacts", "contracts")
out = os.path.join(base, "frontend", "src", "abi")
os.makedirs(out, exist_ok=True)

pairs = [
    (os.path.join(art, "TextbookMarketplace.sol", "TextbookMarketplace.json"), "TextbookMarketplace.json"),
    (os.path.join(art, "CampusToken.sol", "CampusToken.json"), "CampusToken.json"),
    (os.path.join(art, "TextbookReceipt.sol", "TextbookReceipt.json"), "TextbookReceipt.json"),
]
for src, dst in pairs:
    with open(src, "r", encoding="utf-8") as f:
        data = json.load(f)
    with open(os.path.join(out, dst), "w", encoding="utf-8") as f:
        json.dump(data["abi"], f, ensure_ascii=False, indent=2)
    print("ABI exported:", dst, "entries:", len(data["abi"]))
