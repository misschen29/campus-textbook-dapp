// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title CampusToken
 * @notice 校园二手教材平台校内代币（书券 CTK）
 * @dev 标准 ERC20 实现：
 *  - 部署时一次性铸造初始供应量给部署者（平台储备）
 *  - 仅 owner 可后续铸币，避免随意增发
 *  - 教材交易、报价议价均以 CTK 计价与托管结算
 */
contract CampusToken is ERC20, Ownable {
    uint8 private immutable _decimals;

    constructor(address initialOwner, uint256 initialSupply)
        ERC20("Campus Text Token", "CTK")
        Ownable(initialOwner)
    {
        _decimals = 18;
        _mint(initialOwner, initialSupply);
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    /** @notice 仅平台 owner 可铸币，用于补充平台储备 */
    function mint(address to, uint256 amount) public onlyOwner {
        _mint(to, amount);
    }
}
