// ---- Fill this in after you deploy SplitPay.sol (see scripts/deploy.js) ----
export const CONTRACT_ADDRESS = "0x493a469EAb6Ca2fD828caebA4B5ba782a0b1c6AA";

// Arc Testnet network details
export const ARC_TESTNET = {
  chainIdHex: "0x4CF7D2", // 5042002 in hex
  chainIdDecimal: 5042002,
  chainName: "Arc Testnet",
  rpcUrls: ["https://rpc.testnet.arc.network"],
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  blockExplorerUrls: ["https://testnet.arcscan.app"],
};

// USDC ERC-20 interface on Arc Testnet (6 decimals — used for app-level transfers)
export const USDC_ADDRESS = "0x3600000000000000000000000000000000000000";
export const USDC_DECIMALS = 6;

export const USDC_ABI = [
  "function balanceOf(address owner) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
];

export const SPLITPAY_ABI = [
  "function billCount() view returns (uint256)",
  "function createBill(string description, address[] participants, uint256[] amounts) returns (uint256 billId)",
  "function settleDebt(uint256 billId)",
  "function getBill(uint256 billId) view returns (address payer, string description, uint256 totalAmount, uint256 createdAt, address[] participants)",
  "function getDebt(uint256 billId, address participant) view returns (uint256 amount, bool settled)",
  "function getUserBills(address user) view returns (uint256[])",
  "event BillCreated(uint256 indexed billId, address indexed payer, string description, uint256 totalAmount, address[] participants, uint256[] amounts)",
  "event DebtSettled(uint256 indexed billId, address indexed participant, address indexed payer, uint256 amount)",
];
