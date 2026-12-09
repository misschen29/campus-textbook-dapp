// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title TextbookReceipt
 * @notice 成交凭证 NFT：每笔完成的教材交易铸造一枚链上凭证（ERC721），
 *         记录订单、买卖双方、教材、成交金额与时间，凭证不可篡改、可溯源。
 * @dev 仅授权的市场合约（minter）可铸造；代币 URI 指向教材元数据 CID。
 */
contract TextbookReceipt is ERC721, ERC721URIStorage, Ownable {
    struct ReceiptData {
        uint256 orderId;
        address buyer;
        address seller;
        uint256 textbookId;
        uint256 amount;      // 成交 CTK 数量（最小单位）
        uint256 timestamp;
    }

    /// @notice 唯一有权铸造凭证的市场合约地址
    address public minter;
    uint256 public nextTokenId;

    mapping(uint256 => ReceiptData) public receipts;

    event ReceiptMinted(
        uint256 indexed tokenId,
        uint256 indexed orderId,
        address indexed buyer,
        address seller,
        uint256 amount
    );

    constructor(address initialOwner, address _minter)
        ERC721("Campus Textbook Receipt", "CTR")
        Ownable(initialOwner)
    {
        require(_minter != address(0), "Minter cannot be zero");
        minter = _minter;
    }

    modifier onlyMinter() {
        require(msg.sender == minter, "Not authorized minter");
        _;
    }

    /// @notice 平台设置唯一授权铸造地址（市场合约）
    function setMinter(address _minter) external onlyOwner {
        require(_minter != address(0), "Minter cannot be zero");
        minter = _minter;
    }

    /**
     * @notice 铸造一枚成交凭证给交易一方（买家或卖家各持一枚同订单凭证）
     */
    function mint(
        address to,
        uint256 orderId,
        address buyer,
        address seller,
        uint256 textbookId,
        uint256 amount,
        string calldata uri
    ) external onlyMinter returns (uint256 tokenId) {
        nextTokenId += 1;
        tokenId = nextTokenId;
        _safeMint(to, tokenId);
        if (bytes(uri).length > 0) {
            _setTokenURI(tokenId, uri);
        }
        receipts[tokenId] = ReceiptData({
            orderId: orderId,
            buyer: buyer,
            seller: seller,
            textbookId: textbookId,
            amount: amount,
            timestamp: block.timestamp
        });
        emit ReceiptMinted(tokenId, orderId, buyer, seller, amount);
    }

    function tokenURI(uint256 tokenId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721, ERC721URIStorage)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
