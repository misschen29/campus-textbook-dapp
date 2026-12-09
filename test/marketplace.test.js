/**
 * TextbookMarketplace 智能合约测试用例
 * 覆盖：教材发布 → 代币下单托管 → 确认收货结算 → 取消退款 → 信用评价闭环 →
 *       ETH/CTK 兑换赎回 → 议价报价（发起 / 接受 / 拒绝 / 撤回）
 * 运行：npx hardhat test
 */
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("TextbookMarketplace", function () {
  let token;
  let receipt;
  let marketplace;
  let owner, seller, buyer, other;

  const RATE = 1000; // 1 ETH = 1000 CTK
  const PRICE = ethers.parseUnits("100", 18); // 售价 100 CTK
  const ZERO = ethers.parseUnits("0", 18);

  const ct = (v) => ethers.parseUnits(String(v), 18);

  async function bal(addr) {
    return token.balanceOf(addr);
  }

  beforeEach(async () => {
    [owner, seller, buyer, other] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("CampusToken");
    token = await Token.deploy(owner.address, ct("1000000"));
    await token.waitForDeployment();

    const Receipt = await ethers.getContractFactory("TextbookReceipt");
    receipt = await Receipt.deploy(owner.address, owner.address);
    await receipt.waitForDeployment();

    const Market = await ethers.getContractFactory("TextbookMarketplace");
    marketplace = await Market.deploy(owner.address, token.target, receipt.target, RATE);
    await marketplace.waitForDeployment();
    await receipt.setMinter(marketplace.target);

    // 平台代币储备 + 买卖双方初始代币 + 合约 ETH 赎回储备
    await token.connect(owner).transfer(marketplace.target, ct("500000"));
    await token.connect(owner).transfer(seller.address, ct("200"));
    await token.connect(owner).transfer(buyer.address, ct("200"));
    await owner.sendTransaction({ to: marketplace.target, value: ethers.parseEther("10") });

    // 买家授权市场合约划扣代币
    await token.connect(buyer).approve(marketplace.target, ethers.MaxUint256);
  });

  // ===================== 教材发布 =====================
  describe("listTextbook 教材发布", () => {
    it("应成功发布教材并触发 TextbookListed 事件", async () => {
      const tx = await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmTestCID123");

      await expect(tx)
        .to.emit(marketplace, "TextbookListed")
        .withArgs(1, seller.address, PRICE, "QmTestCID123");

      const tb = await marketplace.textbooks(1);
      expect(tb.seller).to.equal(seller.address);
      expect(tb.price).to.equal(PRICE);
      expect(tb.status).to.equal(0);
    });

    it("价格为 0 应失败", async () => {
      await expect(
        marketplace.connect(seller).listTextbook("t", "a", "c", 0, 4, "cid")
      ).to.be.revertedWith("Price must be greater than zero");
    });

    it("成色越界应失败", async () => {
      await expect(
        marketplace.connect(seller).listTextbook("t", "a", "c", PRICE, 9, "cid")
      ).to.be.revertedWith("Condition must be 1-5");
    });
  });

  // ===================== 下单 + 代币托管 =====================
  describe("createOrder 下单与代币托管", () => {
    beforeEach(async () => {
      await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmCID");
    });

    it("买家下单：代币进入合约托管，教材锁定为 Sold", async () => {
      const buyerBefore = await bal(buyer.address);
      const escrowBefore = await bal(marketplace.target);

      await expect(marketplace.connect(buyer).createOrder(1))
        .to.emit(marketplace, "OrderCreated")
        .withArgs(1, 1, buyer.address, seller.address, PRICE);

      expect(await bal(buyer.address)).to.equal(buyerBefore - PRICE);
      expect(await bal(marketplace.target)).to.equal(escrowBefore + PRICE);

      const tb = await marketplace.textbooks(1);
      expect(tb.status).to.equal(1);

      const order = await marketplace.orders(1);
      expect(order.buyer).to.equal(buyer.address);
      expect(order.amount).to.equal(PRICE);
      expect(order.status).to.equal(0);
    });

    it("不能购买自己发布的教材", async () => {
      await expect(
        marketplace.connect(seller).createOrder(1)
      ).to.be.revertedWith("Cannot buy your own textbook");
    });

    it("已被下单锁定的教材不能重复下单", async () => {
      await marketplace.connect(buyer).createOrder(1);
      await expect(
        marketplace.connect(other).createOrder(1)
      ).to.be.revertedWith("Textbook not available");
    });

    it("未授权划扣代币应失败", async () => {
      // other 既未 approve 也无足额授权，下单应在 transferFrom 处回滚
      await expect(
        marketplace.connect(other).createOrder(1)
      ).to.be.reverted;
    });
  });

  // ===================== 确认收货 + 结算 =====================
  describe("confirmReceipt 确认收货与代币结算", () => {
    beforeEach(async () => {
      await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmCID");
      await marketplace.connect(buyer).createOrder(1);
    });

    it("买家确认收货：托管代币结算给卖家，订单完成", async () => {
      const sellerBefore = await bal(seller.address);

      await expect(marketplace.connect(buyer).confirmReceipt(1))
        .to.emit(marketplace, "OrderCompleted")
        .withArgs(1, 1, buyer.address, seller.address, PRICE);

      expect(await bal(seller.address)).to.equal(sellerBefore + PRICE);

      const order = await marketplace.orders(1);
      expect(order.status).to.equal(1);
    });

    it("非买家不能确认收货", async () => {
      await expect(
        marketplace.connect(seller).confirmReceipt(1)
      ).to.be.revertedWith("Only buyer can confirm");
    });

    it("不能重复确认收货", async () => {
      await marketplace.connect(buyer).confirmReceipt(1);
      await expect(
        marketplace.connect(buyer).confirmReceipt(1)
      ).to.be.revertedWith("Order not in created status");
    });
  });

  // ===================== 取消订单 + 退款 =====================
  describe("cancelOrder 取消订单与退款", () => {
    beforeEach(async () => {
      await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmCID");
      await marketplace.connect(buyer).createOrder(1);
    });

    it("买家取消：托管代币退还买家，教材恢复在售", async () => {
      const buyerBefore = await bal(buyer.address);

      await marketplace.connect(buyer).cancelOrder(1);

      expect(await bal(buyer.address)).to.equal(buyerBefore + PRICE);

      const order = await marketplace.orders(1);
      expect(order.status).to.equal(2);

      const tb = await marketplace.textbooks(1);
      expect(tb.status).to.equal(0);
    });

    it("非买家不能取消", async () => {
      await expect(
        marketplace.connect(seller).cancelOrder(1)
      ).to.be.revertedWith("Only buyer can cancel");
    });
  });

  // ===================== 信用评价强制闭环 =====================
  describe("rateCounterparty 信用评价强制闭环", () => {
    beforeEach(async () => {
      await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmCID");
      await marketplace.connect(buyer).createOrder(1);
      await marketplace.connect(buyer).confirmReceipt(1);
    });

    it("买卖双方互评：信用分正确累计，订单闭环完成", async () => {
      await expect(marketplace.connect(buyer).rateCounterparty(1, 5, "书很新，发货快"))
        .to.emit(marketplace, "RatingSubmitted")
        .withArgs(1, buyer.address, seller.address, 5, "书很新，发货快");

      await marketplace.connect(seller).rateCounterparty(1, 4, "交易爽快");

      const sellerCredit = await marketplace.userCredits(seller.address);
      expect(sellerCredit.ratingCount).to.equal(1);
      expect(sellerCredit.totalScore).to.equal(5);
      expect(sellerCredit.averageScore).to.equal(500);
      expect(sellerCredit.completedDeals).to.equal(1);

      const buyerCredit = await marketplace.userCredits(buyer.address);
      expect(buyerCredit.averageScore).to.equal(400);
      expect(buyerCredit.completedDeals).to.equal(1);

      expect(await marketplace.isOrderFullyRated(1)).to.equal(true);
    });

    it("未完成的订单不能评价", async () => {
      await marketplace.connect(seller).listTextbook("线性代数", "同济", "MATH102", PRICE, 4, "QmCID2");
      await marketplace.connect(buyer).createOrder(2);
      await expect(
        marketplace.connect(buyer).rateCounterparty(2, 5, "good")
      ).to.be.revertedWith("Order not completed yet");
    });

    it("同一方不能重复评价", async () => {
      await marketplace.connect(buyer).rateCounterparty(1, 5, "good");
      await expect(
        marketplace.connect(buyer).rateCounterparty(1, 4, "again")
      ).to.be.revertedWith("Buyer already rated");
    });

    it("非订单参与方不能评价", async () => {
      await expect(
        marketplace.connect(other).rateCounterparty(1, 5, "x")
      ).to.be.revertedWith("Not a party to this order");
    });

    it("评分越界（>5）应失败", async () => {
      await expect(
        marketplace.connect(buyer).rateCounterparty(1, 6, "x")
      ).to.be.revertedWith("Score must be 1-5");
    });

    it("仅一方评价时 isOrderFullyRated 为 false", async () => {
      await marketplace.connect(buyer).rateCounterparty(1, 5, "good");
      expect(await marketplace.isOrderFullyRated(1)).to.equal(false);
    });
  });

  // ===================== 代币兑换 / 赎回 =====================
  describe("ETH ↔ CTK 兑换", () => {
    it("buyTokens：按汇率用 ETH 兑换 CTK", async () => {
      const before = await bal(buyer.address);
      await expect(
        marketplace.connect(buyer).buyTokens({ value: ethers.parseEther("1") })
      ).to.emit(marketplace, "TokensPurchased");
      // 1 ETH = 1000 CTK
      expect(await bal(buyer.address)).to.equal(before + ct("1000"));
    });

    it("sellTokens：按汇率赎回 CTK 为 ETH", async () => {
      const ethBefore = await ethers.provider.getBalance(buyer.address);
      await marketplace.connect(buyer).sellTokens(ct("100"));
      const ethAfter = await ethers.provider.getBalance(buyer.address);
      // 100 CTK 赎回 0.1 ETH（扣除 gas 后大于本金口径）
      expect(ethAfter).to.be.greaterThan(ethBefore);
    });

    it("卖出金额为 0 应失败", async () => {
      await expect(
        marketplace.connect(buyer).sellTokens(0)
      ).to.be.revertedWith("Amount must be greater than zero");
    });
  });

  // ===================== 议价报价 =====================
  describe("议价 Offer", () => {
    beforeEach(async () => {
      await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmCID");
    });

    it("买家报价 → 卖家接受：按报价成交生成订单", async () => {
      const offerPrice = ethers.parseUnits("80", 18);
      const buyerBefore = await bal(buyer.address);

      await expect(marketplace.connect(buyer).makeOffer(1, offerPrice))
        .to.emit(marketplace, "OfferMade")
        .withArgs(1, 1, buyer.address, offerPrice);
      // 报价代币已托管
      expect(await bal(buyer.address)).to.equal(buyerBefore - offerPrice);

      await expect(marketplace.connect(seller).acceptOffer(1))
        .to.emit(marketplace, "OfferAccepted");

      const order = await marketplace.orders(1);
      expect(order.amount).to.equal(offerPrice);
      expect(order.buyer).to.equal(buyer.address);
      expect(order.status).to.equal(0);

      const tb = await marketplace.textbooks(1);
      expect(tb.status).to.equal(1);
    });

    it("卖家拒绝报价：代币退还买家", async () => {
      const offerPrice = ethers.parseUnits("80", 18);
      const buyerBefore = await bal(buyer.address);
      await marketplace.connect(buyer).makeOffer(1, offerPrice);

      await expect(marketplace.connect(seller).rejectOffer(1))
        .to.emit(marketplace, "OfferRejected");
      expect(await bal(buyer.address)).to.equal(buyerBefore);
    });

    it("买家撤回报价：代币退还买家", async () => {
      const offerPrice = ethers.parseUnits("80", 18);
      const buyerBefore = await bal(buyer.address);
      await marketplace.connect(buyer).makeOffer(1, offerPrice);

      await expect(marketplace.connect(buyer).cancelOffer(1))
        .to.emit(marketplace, "OfferCancelled");
      expect(await bal(buyer.address)).to.equal(buyerBefore);
    });
  });

  // ===================== 成交凭证 NFT =====================
  describe("成交凭证 Receipt NFT", () => {
    beforeEach(async () => {
      await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmCID");
      await marketplace.connect(buyer).createOrder(1);
    });

    it("确认收货后买卖双方各铸一枚成交凭证，订单记录买家凭证编号", async () => {
      await marketplace.connect(buyer).confirmReceipt(1);

      expect(await receipt.balanceOf(buyer.address)).to.equal(1);
      expect(await receipt.balanceOf(seller.address)).to.equal(1);

      const buyerData = await receipt.receipts(1);
      expect(buyerData.orderId).to.equal(1);
      expect(buyerData.textbookId).to.equal(1);
      expect(buyerData.buyer).to.equal(buyer.address);
      expect(buyerData.seller).to.equal(seller.address);
      expect(buyerData.amount).to.equal(PRICE);

      const sellerData = await receipt.receipts(2);
      expect(sellerData.buyer).to.equal(buyer.address);
      expect(sellerData.seller).to.equal(seller.address);

      const order = await marketplace.orders(1);
      expect(order.receiptTokenId).to.equal(1);
    });
  });

  // ===================== 超时自动结算 =====================
  describe("autoSettle 超时自动结算", () => {
    beforeEach(async () => {
      await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmCID");
      await marketplace.connect(buyer).createOrder(1);
    });

    async function fastForward(seconds) {
      await ethers.provider.send("evm_increaseTime", [seconds]);
      await ethers.provider.send("evm_mine", []);
    }

    it("未超时时触发自动结算应失败", async () => {
      await expect(
        marketplace.connect(other).autoSettle(1)
      ).to.be.revertedWith("Settle window not expired");
    });

    it("超过结算窗口后，任何人可触发结算给卖家并铸凭证", async () => {
      const sellerBefore = await bal(seller.address);
      await fastForward(7 * 24 * 3600 + 1);

      await expect(marketplace.connect(other).autoSettle(1))
        .to.emit(marketplace, "OrderAutoSettled");

      expect(await bal(seller.address)).to.equal(sellerBefore + PRICE);
      expect(await receipt.balanceOf(buyer.address)).to.equal(1);
      expect(await receipt.balanceOf(seller.address)).to.equal(1);
      const order = await marketplace.orders(1);
      expect(order.status).to.equal(1);
    });
  });

  // ===================== 争议申诉与平台裁决 =====================
  describe("争议 Dispute 与裁决", () => {
    beforeEach(async () => {
      await marketplace
        .connect(seller)
        .listTextbook("高等数学", "同济大学", "MATH101", PRICE, 4, "QmCID");
      await marketplace.connect(buyer).createOrder(1);
    });

    it("非订单参与方不能发起争议", async () => {
      await expect(
        marketplace.connect(other).openDispute(1, "book wrong")
      ).to.be.revertedWith("Not a party to this order");
    });

    it("卖家发起争议 → 平台裁决退款给买家：代币退回、教材恢复在售", async () => {
      const buyerBefore = await bal(buyer.address);
      await marketplace.connect(seller).openDispute(1, "买家迟迟未收货");

      await expect(marketplace.connect(owner).resolveDispute(1, true))
        .to.emit(marketplace, "DisputeResolved");

      expect(await bal(buyer.address)).to.equal(buyerBefore + PRICE);
      const order = await marketplace.orders(1);
      expect(order.status).to.equal(2);
      expect(order.disputeReason).to.equal("买家迟迟未收货");
      const tb = await marketplace.textbooks(1);
      expect(tb.status).to.equal(0);
    });

    it("买家发起争议 → 平台裁决放款给卖家：结算并铸凭证", async () => {
      await marketplace.connect(buyer).openDispute(1, "教材与描述不符");

      await expect(marketplace.connect(owner).resolveDispute(1, false))
        .to.emit(marketplace, "DisputeResolved");

      const order = await marketplace.orders(1);
      expect(order.status).to.equal(1);
      expect(await receipt.balanceOf(buyer.address)).to.equal(1);
      expect(await receipt.balanceOf(seller.address)).to.equal(1);
    });

    it("非平台 owner 不能裁决争议", async () => {
      await marketplace.connect(buyer).openDispute(1, "reason");
      await expect(
        marketplace.connect(seller).resolveDispute(1, false)
      ).to.be.reverted;
    });
  });
});
