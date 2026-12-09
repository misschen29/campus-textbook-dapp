// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @notice 成交凭证 NFT 接口（仅市场合约调用铸造）
 */
interface IReceipt {
    function mint(
        address to,
        uint256 orderId,
        address buyer,
        address seller,
        uint256 textbookId,
        uint256 amount,
        string calldata uri
    ) external returns (uint256);
}

/**
 * @title TextbookMarketplace
 * @notice 校园二手教材交易与信用评价 DApp 主合约
 * @dev 核心业务闭环：
 *  1. 卖家发布教材：图片与详情存链下，元数据 CID（哈希）上链存证，不可篡改
 *  2. 买家下单：校内代币 CTK 转入本合约托管（不直接打给卖家），教材锁定为已售
 *  3. 买家确认收货：合约自动把托管代币结算给卖家，订单完成
 *  4. 信用评价强制闭环：订单完成后买卖双方必须互评，评价上链存证、不可篡改，
 *     并实时累计到双方信用画像
 *  5. 议价：买家可对在售教材发起代币报价，卖家接受后按报价成交，也可拒绝 / 买家撤回
 *  6. 兑换：ETH 按固定汇率兑换 CTK，CTK 可赎回为 ETH，点对点转账由代币合约完成
 *
 *  安全设计：
 *  - 所有涉及代币 / 原生币转账的函数加 nonReentrant 防重入
 *  - 先改状态后转账，遵循 Checks-Effects-Interactions
 *  - 状态变更严格校验权限与状态机，防止越权与重复操作
 */
contract TextbookMarketplace is ReentrancyGuard, Ownable {
    // ============================ 枚举 ============================

    enum TextbookStatus {
        Listed,    // 在售中
        Sold,      // 已售出（被下单 / 报价锁定）
        Cancelled  // 卖家主动下架
    }

    enum OrderStatus {
        Created,    // 已下单，代币已托管在合约中
        Completed,  // 买家已确认收货，代币已结算给卖家
        Cancelled,  // 买家取消订单，托管代币已退还
        Disputed    // 争议中，等待平台裁决
    }

    enum OfferStatus {
        Active,     // 报价生效中，等待卖家处理
        Accepted,   // 卖家已接受，已转成订单
        Rejected,   // 卖家已拒绝，代币退还买家
        Cancelled   // 买家已撤回，代币退还买家
    }

    // ============================ 结构体 ============================

    struct Textbook {
        uint256 id;
        address seller;
        string title;
        string author;
        string courseCode;
        uint256 price;        // 售价，单位 CTK（最小单位）
        uint8 condition;      // 成色等级（1-5，5 代表全新）
        string metadataCID;
        TextbookStatus status;
        uint256 createdAt;
    }

    struct Order {
        uint256 id;
        uint256 textbookId;
        address buyer;
        address seller;       // 下单时快照，避免后续归属变化影响结算
        uint256 amount;       // 托管的 CTK 数量
        OrderStatus status;
        bool buyerRated;
        bool sellerRated;
        uint256 createdAt;
        uint256 completedAt;
        uint256 deadline;       // 超时自动结算截止时间（下单时间 + 结算窗口）
        string disputeReason;  // 争议说明
        uint256 receiptTokenId;       // 买家成交凭证 NFT（0 表示尚未铸凭证）
        uint256 sellerReceiptTokenId; // 卖家成交凭证 NFT
    }

    struct Rating {
        uint256 orderId;
        address from;
        address to;
        uint8 score;          // 评分 1-5
        string comment;
        uint256 timestamp;
    }

    struct UserCredit {
        uint256 totalScore;
        uint256 ratingCount;
        uint256 averageScore; // 平均分 × 100，整数存储
        uint256 completedDeals;
    }

    struct Offer {
        uint256 id;
        uint256 textbookId;
        address buyer;
        uint256 amount;       // 报价 CTK 数量，已托管在合约
        OfferStatus status;
        uint256 createdAt;
    }

    // ============================ 状态变量 ============================

    /// @notice 校内代币合约
    IERC20 public immutable token;
    /// @notice 汇率：1 ETH 可兑换的 CTK 数量
    uint256 public immutable ethRate;
    /// @notice 成交凭证 NFT 合约
    IReceipt public immutable receipt;
    /// @notice 订单结算窗口：下单后超过该时长可由任何人触发自动结算
    uint256 public constant SETTLE_WINDOW = 7 days;

    uint256 public textbookCount;
    uint256 public orderCount;
    uint256 public offerCount;

    mapping(uint256 => Textbook) public textbooks;
    mapping(uint256 => Order) public orders;
    mapping(uint256 => Rating[2]) public orderRatings;
    mapping(address => UserCredit) public userCredits;
    mapping(uint256 => Offer) public offers;

    // ============================ 事件 ============================

    event TextbookListed(uint256 indexed textbookId, address indexed seller, uint256 price, string metadataCID);
    event TextbookCancelled(uint256 indexed textbookId, address indexed seller);
    event OrderCreated(uint256 indexed orderId, uint256 indexed textbookId, address indexed buyer, address seller, uint256 amount);
    event OrderCompleted(uint256 indexed orderId, uint256 indexed textbookId, address buyer, address indexed seller, uint256 amount);
    event OrderCancelled(uint256 indexed orderId, address indexed buyer, uint256 refundAmount);
    event RatingSubmitted(uint256 indexed orderId, address indexed from, address indexed to, uint8 score, string comment);
    event OfferMade(uint256 indexed offerId, uint256 indexed textbookId, address indexed buyer, uint256 amount);
    event OfferAccepted(uint256 indexed offerId, uint256 indexed orderId);
    event OfferRejected(uint256 indexed offerId, address indexed buyer, uint256 refundAmount);
    event OfferCancelled(uint256 indexed offerId, address indexed buyer, uint256 refundAmount);
    event TokensPurchased(address indexed buyer, uint256 ethAmount, uint256 tokenAmount);
    event TokensSold(address indexed seller, uint256 ethAmount, uint256 tokenAmount);
    event DisputeOpened(uint256 indexed orderId, address indexed disputer, string reason);
    event DisputeResolved(uint256 indexed orderId, bool refundToBuyer);
    event OrderAutoSettled(uint256 indexed orderId, uint256 indexed textbookId, address seller, uint256 amount);
    event ReceiptIssued(uint256 indexed orderId, uint256 indexed tokenId, address indexed buyer);

    // ============================ 构造函数 ============================

    constructor(
        address _owner,
        address _token,
        address _receipt,
        uint256 _ethRate
    ) Ownable(_owner) {
        require(_token != address(0), "Token address cannot be zero");
        require(_receipt != address(0), "Receipt address cannot be zero");
        require(_ethRate > 0, "Rate must be greater than zero");
        token = IERC20(_token);
        receipt = IReceipt(_receipt);
        ethRate = _ethRate;
    }

    // ============================ 修饰器 ============================

    /// @notice 接收平台注资的 ETH，作为代币赎回储备
    receive() external payable {}

    modifier onlySeller(uint256 textbookId) {
        require(textbooks[textbookId].seller == msg.sender, "Not the seller");
        _;
    }

    // ============================ 代币兑换 ============================

    /**
     * @notice 用 ETH 兑换 CTK，从平台代币储备中划转给买家
     */
    function buyTokens() external payable nonReentrant {
        require(msg.value > 0, "No ETH sent");
        // msg.value 为 wei；ethRate 为每 1 ETH 兑换的 CTK 个数，CTK 同样 18 位小数
        uint256 tokenAmount = msg.value * ethRate;
        require(tokenAmount > 0, "Amount too small");
        require(token.balanceOf(address(this)) >= tokenAmount, "Token reserve insufficient");
        require(token.transfer(msg.sender, tokenAmount), "Token transfer failed");
        emit TokensPurchased(msg.sender, msg.value, tokenAmount);
    }

    /**
     * @notice 用 CTK 赎回 ETH，先把代币收回合约，再按汇率退回 ETH
     */
    function sellTokens(uint256 amount) external nonReentrant {
        require(amount > 0, "Amount must be greater than zero");
        // amount 为 CTK 最小单位；ethRate 个 CTK 赎回 1 ETH
        uint256 ethAmount = amount / ethRate;
        require(ethAmount > 0, "Redeem amount too small");
        require(address(this).balance >= ethAmount, "ETH reserve insufficient");
        require(token.transferFrom(msg.sender, address(this), amount), "Token transfer failed");
        (bool success, ) = payable(msg.sender).call{value: ethAmount}("");
        require(success, "ETH refund failed");
        emit TokensSold(msg.sender, ethAmount, amount);
    }

    // ============================ 教材模块 ============================

    function listTextbook(
        string calldata title,
        string calldata author,
        string calldata courseCode,
        uint256 price,
        uint8 condition,
        string calldata metadataCID
    ) external {
        require(price > 0, "Price must be greater than zero");
        require(condition >= 1 && condition <= 5, "Condition must be 1-5");
        require(bytes(metadataCID).length > 0, "Metadata CID is required");

        textbookCount += 1;
        uint256 newId = textbookCount;

        textbooks[newId] = Textbook({
            id: newId,
            seller: msg.sender,
            title: title,
            author: author,
            courseCode: courseCode,
            price: price,
            condition: condition,
            metadataCID: metadataCID,
            status: TextbookStatus.Listed,
            createdAt: block.timestamp
        });

        emit TextbookListed(newId, msg.sender, price, metadataCID);
    }

    function cancelListing(uint256 textbookId) external onlySeller(textbookId) {
        Textbook storage tb = textbooks[textbookId];
        require(tb.status == TextbookStatus.Listed, "Textbook not listed");
        tb.status = TextbookStatus.Cancelled;
        emit TextbookCancelled(textbookId, msg.sender);
    }

    // ============================ 订单与代币托管 ============================

    /**
     * @notice 买家下单购买教材，CTK 从买家划入合约托管
     */
    function createOrder(uint256 textbookId) external nonReentrant {
        Textbook storage tb = textbooks[textbookId];
        require(tb.id != 0, "Textbook does not exist");
        require(tb.status == TextbookStatus.Listed, "Textbook not available");
        require(tb.seller != msg.sender, "Cannot buy your own textbook");
        require(token.transferFrom(msg.sender, address(this), tb.price), "Token payment failed");

        orderCount += 1;
        uint256 newOrderId = orderCount;

        orders[newOrderId] = Order({
            id: newOrderId,
            textbookId: textbookId,
            buyer: msg.sender,
            seller: tb.seller,
            amount: tb.price,
            status: OrderStatus.Created,
            buyerRated: false,
            sellerRated: false,
            createdAt: block.timestamp,
            completedAt: 0,
            deadline: block.timestamp + SETTLE_WINDOW,
            disputeReason: "",
            receiptTokenId: 0,
            sellerReceiptTokenId: 0
        });

        tb.status = TextbookStatus.Sold;
        emit OrderCreated(newOrderId, textbookId, msg.sender, tb.seller, tb.price);
    }

    /**
     * @notice 结算内部流程：托管代币打给卖家、累计成交、铸造成交凭证 NFT
     */
    function _settleToSeller(Order storage order) internal {
        order.status = OrderStatus.Completed;
        order.completedAt = block.timestamp;
        userCredits[order.buyer].completedDeals += 1;
        userCredits[order.seller].completedDeals += 1;

        uint256 payout = order.amount;
        require(token.transfer(order.seller, payout), "Payout transfer failed");

        uint256 buyerToken = receipt.mint(
            order.buyer,
            order.id,
            order.buyer,
            order.seller,
            order.textbookId,
            payout,
            textbooks[order.textbookId].metadataCID
        );
        // 卖家同持一枚成交凭证，凭证本体独立、订单分别记录双方凭证编号
        uint256 sellerToken = receipt.mint(
            order.seller,
            order.id,
            order.buyer,
            order.seller,
            order.textbookId,
            payout,
            textbooks[order.textbookId].metadataCID
        );
        order.receiptTokenId = buyerToken;
        order.sellerReceiptTokenId = sellerToken;

        emit OrderCompleted(order.id, order.textbookId, order.buyer, order.seller, payout);
        emit ReceiptIssued(order.id, buyerToken, order.buyer);
    }

    /**
     * @notice 买家确认收货，合约把托管 CTK 结算给卖家
     */
    function confirmReceipt(uint256 orderId) external nonReentrant {
        Order storage order = orders[orderId];
        require(order.id != 0, "Order does not exist");
        require(order.buyer == msg.sender, "Only buyer can confirm");
        require(order.status == OrderStatus.Created, "Order not in created status");

        _settleToSeller(order);
    }

    /**
     * @notice 超时自动结算：超过结算窗口仍未确认，任何人可触发把托管代币结算给卖家
     */
    function autoSettle(uint256 orderId) external nonReentrant {
        Order storage order = orders[orderId];
        require(order.id != 0, "Order does not exist");
        require(order.status == OrderStatus.Created, "Order not in created status");
        require(block.timestamp > order.deadline, "Settle window not expired");

        _settleToSeller(order);
        emit OrderAutoSettled(orderId, order.textbookId, order.seller, order.amount);
    }

    /**
     * @notice 交易双方对订单发起争议，进入平台裁决流程
     */
    function openDispute(uint256 orderId, string calldata reason) external nonReentrant {
        Order storage order = orders[orderId];
        require(order.id != 0, "Order does not exist");
        require(order.status == OrderStatus.Created, "Order cannot be disputed");
        require(order.buyer == msg.sender || order.seller == msg.sender, "Not a party to this order");
        require(bytes(reason).length > 0, "Dispute reason required");

        order.status = OrderStatus.Disputed;
        order.disputeReason = reason;
        emit DisputeOpened(orderId, msg.sender, reason);
    }

    /**
     * @notice 平台（owner）裁决争议：true 退款给买家并恢复教材在售；false 放款给卖家
     */
    function resolveDispute(uint256 orderId, bool refundToBuyer) external onlyOwner nonReentrant {
        Order storage order = orders[orderId];
        require(order.id != 0, "Order does not exist");
        require(order.status == OrderStatus.Disputed, "Order not in dispute");

        if (refundToBuyer) {
            order.status = OrderStatus.Cancelled;
            textbooks[order.textbookId].status = TextbookStatus.Listed;
            require(token.transfer(order.buyer, order.amount), "Refund transfer failed");
        } else {
            _settleToSeller(order);
        }

        emit DisputeResolved(orderId, refundToBuyer);
    }

    /**
     * @notice 买家取消订单，托管 CTK 原路退还，教材恢复在售
     */
    function cancelOrder(uint256 orderId) external nonReentrant {
        Order storage order = orders[orderId];
        require(order.id != 0, "Order does not exist");
        require(order.buyer == msg.sender, "Only buyer can cancel");
        require(order.status == OrderStatus.Created, "Order cannot be cancelled");

        order.status = OrderStatus.Cancelled;
        textbooks[order.textbookId].status = TextbookStatus.Listed;

        uint256 refund = order.amount;
        require(token.transfer(order.buyer, refund), "Refund transfer failed");

        emit OrderCancelled(orderId, msg.sender, refund);
    }

    // ============================ 议价报价 ============================

    /**
     * @notice 买家对在售教材发起报价，报价 CTK 先托管到合约
     */
    function makeOffer(uint256 textbookId, uint256 amount) external nonReentrant {
        Textbook storage tb = textbooks[textbookId];
        require(tb.id != 0, "Textbook does not exist");
        require(tb.status == TextbookStatus.Listed, "Textbook not available");
        require(tb.seller != msg.sender, "Cannot offer on your own textbook");
        require(amount > 0, "Offer amount must be greater than zero");
        require(token.transferFrom(msg.sender, address(this), amount), "Offer token transfer failed");

        offerCount += 1;
        uint256 newOfferId = offerCount;
        offers[newOfferId] = Offer({
            id: newOfferId,
            textbookId: textbookId,
            buyer: msg.sender,
            amount: amount,
            status: OfferStatus.Active,
            createdAt: block.timestamp
        });

        emit OfferMade(newOfferId, textbookId, msg.sender, amount);
    }

    /**
     * @notice 卖家接受报价：报价代币转为订单托管，教材锁定
     */
    function acceptOffer(uint256 offerId) external nonReentrant {
        Offer storage offer = offers[offerId];
        require(offer.id != 0, "Offer not exist");
        require(offer.status == OfferStatus.Active, "Offer not active");

        Textbook storage tb = textbooks[offer.textbookId];
        require(tb.seller == msg.sender, "Not the seller");
        require(tb.status == TextbookStatus.Listed, "Textbook not available");

        offer.status = OfferStatus.Accepted;

        orderCount += 1;
        uint256 newOrderId = orderCount;
        orders[newOrderId] = Order({
            id: newOrderId,
            textbookId: offer.textbookId,
            buyer: offer.buyer,
            seller: tb.seller,
            amount: offer.amount,
            status: OrderStatus.Created,
            buyerRated: false,
            sellerRated: false,
            createdAt: block.timestamp,
            completedAt: 0,
            deadline: block.timestamp + SETTLE_WINDOW,
            disputeReason: "",
            receiptTokenId: 0,
            sellerReceiptTokenId: 0
        });
        tb.status = TextbookStatus.Sold;

        emit OrderCreated(newOrderId, offer.textbookId, offer.buyer, tb.seller, offer.amount);
        emit OfferAccepted(offerId, newOrderId);
    }

    /**
     * @notice 卖家拒绝报价，退还报价代币给买家
     */
    function rejectOffer(uint256 offerId) external nonReentrant {
        Offer storage offer = offers[offerId];
        require(offer.id != 0, "Offer not exist");
        require(offer.status == OfferStatus.Active, "Offer not active");
        require(textbooks[offer.textbookId].seller == msg.sender, "Not the seller");

        offer.status = OfferStatus.Rejected;
        require(token.transfer(offer.buyer, offer.amount), "Refund transfer failed");
        emit OfferRejected(offerId, offer.buyer, offer.amount);
    }

    /**
     * @notice 买家撤回报价，退还报价代币
     */
    function cancelOffer(uint256 offerId) external nonReentrant {
        Offer storage offer = offers[offerId];
        require(offer.id != 0, "Offer not exist");
        require(offer.status == OfferStatus.Active, "Offer not active");
        require(offer.buyer == msg.sender, "Not the offer buyer");

        offer.status = OfferStatus.Cancelled;
        require(token.transfer(offer.buyer, offer.amount), "Refund transfer failed");
        emit OfferCancelled(offerId, offer.buyer, offer.amount);
    }

    // ============================ 信用评价闭环 ============================

    function rateCounterparty(uint256 orderId, uint8 score, string calldata comment) external {
        Order storage order = orders[orderId];
        require(order.id != 0, "Order does not exist");
        require(order.status == OrderStatus.Completed, "Order not completed yet");
        require(score >= 1 && score <= 5, "Score must be 1-5");

        address from = msg.sender;
        address to;
        uint256 ratingSlot;

        if (from == order.buyer) {
            require(!order.buyerRated, "Buyer already rated");
            order.buyerRated = true;
            to = order.seller;
            ratingSlot = 0;
        } else if (from == order.seller) {
            require(!order.sellerRated, "Seller already rated");
            order.sellerRated = true;
            to = order.buyer;
            ratingSlot = 1;
        } else {
            revert("Not a party to this order");
        }

        orderRatings[orderId][ratingSlot] = Rating({
            orderId: orderId,
            from: from,
            to: to,
            score: score,
            comment: comment,
            timestamp: block.timestamp
        });

        UserCredit storage credit = userCredits[to];
        credit.totalScore += score;
        credit.ratingCount += 1;
        credit.averageScore = (credit.totalScore * 100) / credit.ratingCount;

        emit RatingSubmitted(orderId, from, to, score, comment);
    }

    // ============================ 查询辅助 ============================

    function isOrderFullyRated(uint256 orderId) external view returns (bool) {
        Order storage order = orders[orderId];
        return order.buyerRated && order.sellerRated;
    }

    function getOrderRatings(uint256 orderId) external view returns (Rating[2] memory) {
        return orderRatings[orderId];
    }

    function getUserCredit(address user) external view returns (UserCredit memory) {
        return userCredits[user];
    }

    /** @notice 读取某本教材当前生效及历史报价 */
    function getOffersByTextbook(uint256 textbookId) external view returns (Offer[] memory) {
        Offer[] memory result = new Offer[](offerCount);
        uint256 count = 0;
        for (uint256 i = 1; i <= offerCount; i++) {
            if (offers[i].textbookId == textbookId) {
                result[count] = offers[i];
                count++;
            }
        }
        // 截断到实际数量
        Offer[] memory trimmed = new Offer[](count);
        for (uint256 j = 0; j < count; j++) {
            trimmed[j] = result[j];
        }
        return trimmed;
    }
}
