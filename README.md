# 校园二手教材交易与信用评价 DApp

基于区块链的校园二手教材交易与信用评价去中心化应用（课程创新实验）。

## 快速上手（在别人电脑上跑起来）

环境要求：Node.js 18 及以上（开发环境为 v22）、对应 npm；本地演示**不需要**安装 MetaMask、**不需要**外网、**不需要**配置 `.env` 私钥。

最快方式：解压代码后，在项目根目录与 `frontend` 目录分别执行一次 `npm install`，然后双击根目录的 `start-demo.bat`，它会自动依次启动本地节点、部署合约并灌入演示数据、启动前端；最后在浏览器打开 `http://localhost:5173/` 即可。

分步命令、演示角色切换与完整流程见下方「四、本地链演示」。若需连接 Sepolia 测试网或重新部署合约，才需要在 `.env` 配置测试网私钥。

## 一、功能闭环

围绕「校内代币 + 教材交易 + 信用存证」构建完整链上流程：

- **校内代币 CTK**：标准 ERC20 代币（CampusToken），按固定汇率 1 ETH = 1000 CTK 双向兑换（买入 / 赎回），支持点对点转账；买书、报价均以 CTK 托管结算。
- **教材发布**：卖家填写书名、作者、课程代码、售价（CTK）、成色，元数据 CID 上链存证；图片与详情存链下，链上仅存内容哈希，不可篡改。
- **下单托管**：买家下单后 CTK 转入主合约托管，不直接打给卖家；教材锁定为已售。
- **确认收货结算**：买家确认收货后，合约自动把托管代币结算给卖家；买家取消订单则原路退款、教材恢复在售。
- **议价报价**：买家可对在售教材发起代币报价，卖家接受后按报价成交，也可拒绝；报价买家可撤回，报价代币在处理前托管在合约内。
- **信用评价强制闭环**：订单完成后买卖双方互评，评分 1–5，评价与信用分上链存证；每方每单只能评一次，防刷单、防抵赖，信用画像跨交易长期累计。
- **市场检索**：教材市场支持按书名 / 课程 / 作者关键词搜索、成色筛选，以及按最新发布、价格升序 / 降序排序。
- **钱包资产页**：实时读取 ETH 与 CTK 余额，完成兑换、赎回、点对点转账。
- **个人信用页**：展示信用平均分、成交笔数、收到的评价明细。

## 二、技术栈

Solidity 0.8.26、OpenZeppelin（ERC20 / ERC721 / ReentrancyGuard / Ownable）、Hardhat、Chai、ethers.js v6、React 18、Vite、Tailwind CSS。

## 三、目录说明

```
contracts/CampusToken.sol           校内代币合约（标准 ERC20，CTK）
contracts/TextbookMarketplace.sol   主合约：发布 / 托管 / 结算 / 退款 / 兑换 / 议价 / 信用评价
contracts/TextbookReceipt.sol       成交凭证合约（标准 ERC721，CTR），结算后向买卖双方各铸一枚
test/marketplace.test.js            合约单元测试（31 个用例）
scripts/deploy.js                   部署脚本（本地链 / Sepolia 通用，自动写回前端地址与汇率）
scripts/demo.js                     命令行端到端演示脚本（兑币 → 发布 → 托管 → 结算 → 互评）
scripts/verify_e2e.js               复用前端同源 ABI 的端到端校验脚本
frontend/                           React 前端（本地演示账户直连 / MetaMask 两种模式）
```

## 四、本地链演示（现场汇报默认方式，不依赖外网与钱包）

### 1. 安装依赖

项目根目录执行：

```powershell
npm install
cd frontend
npm install
cd ..
```

### 2. 启动本地节点（终端 1，保持不关）

> 想省事可直接双击项目根目录的 `start-demo.bat`，它会自动开三个窗口依次完成：起节点 → 部署并灌入演示数据 → 起前端，无需手动敲下面三步命令。

```powershell
npx hardhat node
```

看到 `Started HTTP and WebSocket JSON-RPC server at http://127.0.0.1:8545/` 即启动成功。

### 3. 部署合约到本地链（终端 2）

```powershell
npx hardhat run scripts/deploy.js --network localhost
```

部署成功后，代币与市场合约地址、汇率会自动写入 `frontend/src/config.js`，并在 `deployments/localhost.json` 留档；脚本会自动向市场注入代币储备、向合约注入 ETH 赎回储备。

> 注意：本地 Hardhat 链是内存存储，**节点一旦关闭或重启，链上教材、订单、评价等数据会全部清空**。重新启动 `npx hardhat node` 后，在项目根目录跑一条 `npm run reset:local`，即可重新部署合约并灌入一套演示数据（8 本教材 + 1 笔成交互评闭环）；等价于依次执行 `npm run deploy:local` 和 `npm run seed:local`。
>
> 若前端打开后市场列表是空白：先按 `F5` 刷新浏览器重新连链；若仍为空，多半是当前节点是空的（刚重启未灌数据），按上一条跑 `npm run reset:local` 后再刷新即可。

### 4. 启动前端（终端 3）

```powershell
cd frontend
npm run dev
```

浏览器打开终端提示的地址（默认 `http://localhost:5173/`，端口被占用时顺延到 5174）。

### 5. 选择演示角色

页面右上角提供两个本地演示账户，点击即可切换，无需导入私钥、无需 MetaMask：

- **以卖家演示**：Hardhat 节点账户 #0（0xf39F…2266），负责发布教材、处理报价、回评买家；
- **以买家演示**：Hardhat 节点账户 #1（0x7099…79C8），负责兑币、下单、报价、确认收货、评价卖家。

已连接后，导航栏的「卖家 / 买家」按钮可随时在两个角色间切换。

### 6. 演示流程

1. 切到**买家** →「钱包资产」→ 用少量 ETH 兑换 CTK（也可直接演示后续流程，脚本部署后账户已有演示余额）；
2. 切到**卖家** →「发布教材」填写书名、作者、课程、售价、成色 → 发布上链；
3. 切到**买家** →「教材市场」搜索 / 筛选找到该教材 →「立即购买」，代币托管进合约；
4. 买家 →「我的订单」→「确认收货（结算）」，合约把托管代币打给卖家；
5. 买家在订单页「去评价」给卖家打分写评语；切到**卖家** →「我的订单」→「去评价」回评买家；
6. 双方评价完成后，订单显示「✓ 双方已完成信用评价（闭环完成）」；
7. **议价演示**：买家在教材详情页输入报价金额 →「发起报价」；切到卖家 → 详情页「接受报价」（或「拒绝」），买家也可「撤回报价」；
8. 「钱包资产」页可查看余额变化、赎回 ETH 或点对点转账；「我的信用」页可查看双方信用分与评价明细。

### 7. 合约测试

```powershell
npx hardhat test
```

预期结果：**31 passing**。

### 8. 命令行端到端演示（可选）

保持本地节点运行，另开终端：

```powershell
npx hardhat run scripts/demo.js --network localhost
npx hardhat run scripts/verify_e2e.js --network localhost
```

`demo.js` 自动跑通一笔教材交易（兑币 → 发布 → 托管 → 结算 → 互评）；`verify_e2e.js` 复用前端同源 ABI 校验兑币、托管、结算、互评、报价成交全流程与回读字段。

### 9. 灌入演示数据（可选）

向当前网络批量发布 8 本示例教材；本地链额外自动完成一笔成交 + 双方互评闭环：

```powershell
# 本地链演示数据
npx hardhat run scripts/seed.js --network localhost

# Sepolia 测试网实证数据（需 .env 配置 PRIVATE_KEY）
npx hardhat run scripts/seed.js --network sepolia
```

## 五、Sepolia 测试网实证

当前代币版合约已真实部署到 Ethereum Sepolia 测试网，链上可查：

- 市场合约（TextbookMarketplace）：`0x0A3f06Fc633Cf9a601CAd4B75a8A87edF526e37e`
- 校内代币（CampusToken / CTK）：`0x7bb0e969448BF8B6bd8Be3163585c15394FCbb5d`
- 成交凭证（TextbookReceipt / CTR）：`0x7aa2E4eEF8498C78221538853BC2898C344e50f8`
- 浏览器查看：https://sepolia.etherscan.io/address/0x0A3f06Fc633Cf9a601CAd4B75a8A87edF526e37e

前端「MetaMask」入口把钱包切到 Sepolia 即可读取该网络上的合约与余额；现场演示默认走本地链，避免依赖外网 RPC。前端已内置双网络地址：本地演示读本地链部署，MetaMask 连接 Sepolia 时自动切换到上述实证地址。

在根目录 `.env` 配置 `PRIVATE_KEY` 后可重新部署到 Sepolia：

```
PRIVATE_KEY=你的测试网钱包私钥
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
```

```powershell
npx hardhat run scripts/deploy.js --network sepolia
```

> 说明：Sepolia 上市场合约仅注入了代币储备，未注入 ETH 赎回储备；测试网演示以兑换、下单、托管、结算、评价、报价为主，「赎回 ETH」需合约内有 ETH 余额时才可用。早期 ETH 直接结算的旧版合约地址 `0xb27185A0adf8E1Ce91A60151dbDfd26459F19378` 已被代币版取代，仅作历史记录。
