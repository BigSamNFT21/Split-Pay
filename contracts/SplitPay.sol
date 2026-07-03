// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Minimal interface for the USDC ERC-20 on Arc.
/// Arc exposes USDC both as the native gas balance (18 decimals) and as a
/// standard ERC-20 (6 decimals) at a fixed precompile address. We use the
/// ERC-20 interface here for all app-level transfers, per Arc's own guidance.
interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function decimals() external view returns (uint8);
}

/// @title SplitPay
/// @notice Lets a group of friends record a shared bill on-chain and settle
/// what they owe each other directly in USDC. Fully on-chain: every bill and
/// every settlement is a permanent, verifiable record.
contract SplitPay {
    /// @dev Fixed USDC ERC-20 address on Arc Testnet.
    IERC20 public constant USDC = IERC20(0x3600000000000000000000000000000000000000);

    struct Bill {
        address payer;          // who fronted the money and is owed
        string description;     // e.g. "Dinner at Osu"
        uint256 totalAmount;    // sum of all participant shares, in USDC (6 decimals)
        uint256 createdAt;
        address[] participants; // everyone who owes a share (payer excluded)
    }

    uint256 public billCount;

    mapping(uint256 => Bill) private bills;
    // billId => participant => amount owed (in USDC units, 6 decimals)
    mapping(uint256 => mapping(address => uint256)) public owed;
    // billId => participant => settled?
    mapping(uint256 => mapping(address => bool)) public isSettled;
    // address => bill ids they're involved in (as payer or participant)
    mapping(address => uint256[]) private userBills;

    event BillCreated(
        uint256 indexed billId,
        address indexed payer,
        string description,
        uint256 totalAmount,
        address[] participants,
        uint256[] amounts
    );

    event DebtSettled(
        uint256 indexed billId,
        address indexed participant,
        address indexed payer,
        uint256 amount
    );

    error LengthMismatch();
    error NoParticipants();
    error ZeroAmount();
    error DuplicateParticipant();
    error PayerCannotOweSelf();
    error BillDoesNotExist();
    error NothingOwed();
    error AlreadySettled();
    error TransferFailed();

    modifier billExists(uint256 billId) {
        if (billId == 0 || billId > billCount) revert BillDoesNotExist();
        _;
    }

    /// @notice Create a new bill. msg.sender is recorded as the payer
    /// (the person who fronted the money and is owed by everyone else).
    /// @param description Short label for the bill.
    /// @param participants Wallet addresses of friends who owe a share.
    /// @param amounts Each participant's share, in USDC units (6 decimals).
    function createBill(
        string calldata description,
        address[] calldata participants,
        uint256[] calldata amounts
    ) external returns (uint256 billId) {
        if (participants.length != amounts.length) revert LengthMismatch();
        if (participants.length == 0) revert NoParticipants();

        uint256 total;
        for (uint256 i = 0; i < participants.length; i++) {
            address p = participants[i];
            if (p == msg.sender) revert PayerCannotOweSelf();
            if (amounts[i] == 0) revert ZeroAmount();
            for (uint256 j = 0; j < i; j++) {
                if (participants[j] == p) revert DuplicateParticipant();
            }
            total += amounts[i];
        }

        billCount += 1;
        billId = billCount;

        Bill storage b = bills[billId];
        b.payer = msg.sender;
        b.description = description;
        b.totalAmount = total;
        b.createdAt = block.timestamp;
        b.participants = participants;

        for (uint256 i = 0; i < participants.length; i++) {
            owed[billId][participants[i]] = amounts[i];
            userBills[participants[i]].push(billId);
        }
        userBills[msg.sender].push(billId);

        emit BillCreated(billId, msg.sender, description, total, participants, amounts);
    }

    /// @notice Settle your share of a bill. You must have approved this
    /// contract to spend at least your owed amount of USDC beforehand.
    function settleDebt(uint256 billId) external billExists(billId) {
        uint256 amount = owed[billId][msg.sender];
        if (amount == 0) revert NothingOwed();
        if (isSettled[billId][msg.sender]) revert AlreadySettled();

        isSettled[billId][msg.sender] = true;

        address payer = bills[billId].payer;
        bool ok = USDC.transferFrom(msg.sender, payer, amount);
        if (!ok) revert TransferFailed();

        emit DebtSettled(billId, msg.sender, payer, amount);
    }

    // ---------- Views ----------

    function getBill(uint256 billId)
        external
        view
        billExists(billId)
        returns (
            address payer,
            string memory description,
            uint256 totalAmount,
            uint256 createdAt,
            address[] memory participants
        )
    {
        Bill storage b = bills[billId];
        return (b.payer, b.description, b.totalAmount, b.createdAt, b.participants);
    }

    function getDebt(uint256 billId, address participant)
        external
        view
        returns (uint256 amount, bool settled)
    {
        return (owed[billId][participant], isSettled[billId][participant]);
    }

    /// @notice All bill ids an address is involved in, as payer or participant.
    function getUserBills(address user) external view returns (uint256[] memory) {
        return userBills[user];
    }
}
