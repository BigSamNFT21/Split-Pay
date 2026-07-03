# SplitPay — split bills with friends, settle onchain on Arc

Fully onchain bill splitting. Create a bill, split it among your friends'
wallets, and each person settles their share with a direct USDC transfer on
Arc Testnet. Every bill and every payment is a permanent record in the
`SplitPay` smart contract — no spreadsheets, no "I'll pay you back."

## How it works

- `contracts/SplitPay.sol` — the contract. `createBill()` records who paid
  and who owes what. `settleDebt()` lets a participant pay their share
  straight to the payer in USDC.
- `frontend/` — a React app to connect a wallet, create bills, and settle up.
- Arc Testnet uses USDC as its native gas token, but for app logic (transfers,
  approvals, balances) you use its **ERC-20 interface**, which is what this
  contract and frontend do. That interface lives at a fixed address:
  `0x3600000000000000000000000000000000000000` (6 decimals).

## 1. Get set up

You'll need:
- [MetaMask](https://metamask.io) (or another EVM wallet)
- [Node.js](https://nodejs.org) 18+
- Some testnet USDC from the [Circle Faucet](https://faucet.circle.com) —
  select **Arc Testnet** as the network. This USDC pays both your gas fees
  and the bills themselves.

Add Arc Testnet to your wallet:
| | |
|---|---|
| Network Name | Arc Testnet |
| RPC URL | `https://rpc.testnet.arc.network` |
| Chain ID | `5042002` |
| Currency Symbol | USDC |
| Block Explorer | `https://testnet.arcscan.app` |

## 2. Deploy the contract

```bash
# in the project root
cp .env.example .env
# edit .env: paste your wallet's private key (a testnet-only wallet — never your main one)

npm install
npx hardhat compile
npm run deploy
```

This prints the deployed contract address. Copy it.

> Note: this sandbox's network access blocks Hardhat's automatic Solidity
> compiler download (it can only reach npm's registry, not
> binaries.soliditylang.org). The contract has already been verified to
> compile cleanly using `solc` directly — see `artifacts-manual/` for the
> ABI and bytecode. On your own machine, with normal internet access,
> `npx hardhat compile` will work as-is.

## 3. Wire up the frontend

Open `frontend/src/contract.js` and set:

```js
export const CONTRACT_ADDRESS = "0xTheAddressYouJustDeployed";
```

Then run it:

```bash
cd frontend
npm install
npm run dev
```

Open the URL it prints (usually `http://localhost:5173`), connect your
wallet, and you're in.

## 4. Using it

1. **Create a bill** — describe what it was for, add each friend's wallet
   address and their share in USDC, hit Create bill. You (the connected
   wallet) are recorded as the payer everyone owes.
2. **Settle up** — anyone who owes money on a bill sees a "Pay your share"
   button when they connect. The app first requests a USDC approval (one
   time, or whenever the allowance runs low), then calls `settleDebt`, which
   transfers USDC straight to the payer.
3. Everything — the bill, the split, who's paid and who hasn't — lives in the
   contract, so it's the same for every participant, no syncing needed.

## Project structure

```
splitpay/
├── contracts/
│   └── SplitPay.sol        # the onchain ledger + settlement contract
├── scripts/
│   └── deploy.js           # deploy script for Arc Testnet
├── hardhat.config.js
├── frontend/
│   ├── src/
│   │   ├── App.jsx         # UI: wallet connect, create bill, settle up
│   │   ├── contract.js     # contract address, ABI, Arc network config
│   │   └── styles.css
│   └── ...
└── artifacts-manual/       # pre-compiled ABI + bytecode (verified working)
```

## Where to go next

- **Bulk settlement** — let a payer close out an entire bill in one tx if
  everyone's approved.
- **Notifications** — listen for `BillCreated` / `DebtSettled` events and
  push a notification (e.g. via a bot or email) to participants.
- **ENS-style names** — swap raw addresses for saved friend nicknames in
  the frontend (stored in local state or a small backend), so you're not
  pasting `0x...` every time.
- **Multi-currency** — Arc also supports EURC; the contract could accept a
  token address per bill instead of hardcoding USDC.
