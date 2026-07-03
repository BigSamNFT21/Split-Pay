import React, { useCallback, useEffect, useState } from "react";
import { BrowserProvider, Contract, parseUnits, formatUnits } from "ethers";
import {
  CONTRACT_ADDRESS,
  ARC_TESTNET,
  USDC_ADDRESS,
  USDC_ABI,
  USDC_DECIMALS,
  SPLITPAY_ABI,
} from "./contract.js";

function short(addr) {
  if (!addr) return "";
  return addr.slice(0, 6) + "…" + addr.slice(-4);
}

function useSplitPay() {
  const [account, setAccount] = useState(null);
  const [provider, setProvider] = useState(null);
  const [wrongNetwork, setWrongNetwork] = useState(false);

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      alert("No wallet found. Install MetaMask to use SplitPay.");
      return;
    }
    const p = new BrowserProvider(window.ethereum);
    await window.ethereum.request({ method: "eth_requestAccounts" });
    const network = await p.getNetwork();
    if (Number(network.chainId) !== ARC_TESTNET.chainIdDecimal) {
      try {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: ARC_TESTNET.chainIdHex }],
        });
      } catch (switchError) {
        if (switchError.code === 4902) {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: ARC_TESTNET.chainIdHex,
                chainName: ARC_TESTNET.chainName,
                rpcUrls: ARC_TESTNET.rpcUrls,
                nativeCurrency: ARC_TESTNET.nativeCurrency,
                blockExplorerUrls: ARC_TESTNET.blockExplorerUrls,
              },
            ],
          });
        }
      }
    }
    const signer = await p.getSigner();
    setProvider(p);
    setAccount(await signer.getAddress());
    setWrongNetwork(false);
  }, []);

  useEffect(() => {
    if (!window.ethereum) return;
    window.ethereum.on?.("accountsChanged", (accs) => {
      setAccount(accs[0] || null);
    });
    window.ethereum.on?.("chainChanged", () => window.location.reload());
  }, []);

  return { account, provider, wrongNetwork, connect };
}

function ParticipantRow({ row, onChange, onRemove, removable }) {
  return (
    <div className="row">
      <input
        className="mono"
        placeholder="0xFriendAddress…"
        value={row.address}
        onChange={(e) => onChange({ ...row, address: e.target.value })}
      />
      <input
        className="mono amount-input"
        placeholder="0.00"
        inputMode="decimal"
        value={row.amount}
        onChange={(e) => onChange({ ...row, amount: e.target.value })}
      />
      {removable && (
        <button type="button" className="ghost-btn" onClick={onRemove}>
          ×
        </button>
      )}
    </div>
  );
}

function ReceiptCard({ bill, account, splitPayContract, usdcContract, onSettled }) {
  const [busy, setBusy] = useState(false);
  const isPayer = bill.payer.toLowerCase() === account?.toLowerCase();
  const myDebt = bill.debts.find(
    (d) => d.address.toLowerCase() === account?.toLowerCase()
  );

  const handleSettle = async () => {
    if (!myDebt) return;
    setBusy(true);
    try {
      const amountUnits = myDebt.amountRaw;
      const allowance = await usdcContract.allowance(account, CONTRACT_ADDRESS);
      if (allowance < amountUnits) {
        const approveTx = await usdcContract.approve(CONTRACT_ADDRESS, amountUnits);
        await approveTx.wait();
      }
      const tx = await splitPayContract.settleDebt(bill.id);
      await tx.wait();
      onSettled();
    } catch (err) {
      console.error(err);
      alert(err?.shortMessage || err?.message || "Transaction failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="receipt">
      <div className="receipt-tear top" />
      <div className="receipt-body">
        <div className="receipt-head">
          <span className="eyebrow">BILL #{String(bill.id).padStart(4, "0")}</span>
          <span className="eyebrow">{bill.date}</span>
        </div>
        <h3 className="receipt-title">{bill.description || "Untitled bill"}</h3>
        <div className="receipt-line" />
        <div className="receipt-meta">
          <span>PAID BY</span>
          <span className="mono">{isPayer ? "YOU" : short(bill.payer)}</span>
        </div>
        <div className="receipt-line dashed" />
        <div className="receipt-items">
          {bill.debts.map((d) => (
            <div className="receipt-item" key={d.address}>
              <span className="mono">
                {d.address.toLowerCase() === account?.toLowerCase() ? "YOU" : short(d.address)}
              </span>
              <span className={"mono amount " + (d.settled ? "settled" : "pending")}>
                {d.amount} USDC
              </span>
            </div>
          ))}
        </div>
        <div className="receipt-line" />
        <div className="receipt-total">
          <span>TOTAL</span>
          <span className="mono">{bill.total} USDC</span>
        </div>
      </div>
      {myDebt && !myDebt.settled && (
        <button className="settle-btn" disabled={busy} onClick={handleSettle}>
          {busy ? "Settling…" : `Pay your share · ${myDebt.amount} USDC`}
        </button>
      )}
      {myDebt && myDebt.settled && <div className="stamp">SETTLED</div>}
      <div className="receipt-tear bottom" />
    </div>
  );
}

export default function App() {
  const { account, provider, connect } = useSplitPay();
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(false);
  const [description, setDescription] = useState("");
  const [rows, setRows] = useState([{ address: "", amount: "" }]);
  const [creating, setCreating] = useState(false);

  const getContracts = useCallback(async () => {
    if (!provider) return {};
    const signer = await provider.getSigner();
    const splitPayContract = new Contract(CONTRACT_ADDRESS, SPLITPAY_ABI, signer);
    const usdcContract = new Contract(USDC_ADDRESS, USDC_ABI, signer);
    return { splitPayContract, usdcContract };
  }, [provider]);

  const loadBills = useCallback(async () => {
    if (!provider || !account) return;
    setLoading(true);
    try {
      const { splitPayContract } = await getContracts();
      const ids = await splitPayContract.getUserBills(account);
      const uniqueIds = [...new Set(ids.map((i) => i.toString()))];
      const loaded = await Promise.all(
        uniqueIds.map(async (id) => {
          const [payer, desc, total, createdAt, participants] =
            await splitPayContract.getBill(id);
          const debts = await Promise.all(
            participants.map(async (p) => {
              const [amountRaw, settled] = await splitPayContract.getDebt(id, p);
              return {
                address: p,
                amountRaw,
                amount: formatUnits(amountRaw, USDC_DECIMALS),
                settled,
              };
            })
          );
          return {
            id,
            payer,
            description: desc,
            total: formatUnits(total, USDC_DECIMALS),
            date: new Date(Number(createdAt) * 1000).toLocaleDateString(),
            debts,
          };
        })
      );
      loaded.sort((a, b) => Number(b.id) - Number(a.id));
      setBills(loaded);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [provider, account, getContracts]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  const addRow = () => setRows([...rows, { address: "", amount: "" }]);
  const updateRow = (idx, newRow) => {
    const next = [...rows];
    next[idx] = newRow;
    setRows(next);
  };
  const removeRow = (idx) => setRows(rows.filter((_, i) => i !== idx));

  const total = rows.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);

  const handleCreate = async (e) => {
    e.preventDefault();
    const clean = rows.filter((r) => r.address && r.amount);
    if (clean.length === 0) {
      alert("Add at least one friend and their share.");
      return;
    }
    setCreating(true);
    try {
      const { splitPayContract } = await getContracts();
      const addresses = clean.map((r) => r.address.trim());
      const amounts = clean.map((r) => parseUnits(r.amount.trim(), USDC_DECIMALS));
      const tx = await splitPayContract.createBill(description || "Split bill", addresses, amounts);
      await tx.wait();
      setDescription("");
      setRows([{ address: "", amount: "" }]);
      await loadBills();
    } catch (err) {
      console.error(err);
      alert(err?.shortMessage || err?.message || "Could not create bill.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="wordmark">
          Split<span className="accent">Pay</span>
          <span className="chip">Arc Testnet</span>
        </div>
        {account ? (
          <div className="account-pill mono">{short(account)}</div>
        ) : (
          <button className="connect-btn" onClick={connect}>
            Connect Wallet
          </button>
        )}
      </header>

      <section className="hero">
        <h1>Split the bill. Settle in USDC. Onchain, always.</h1>
        <p>
          Every bill you create and every debt you settle is written straight to
          Arc — no spreadsheets, no "I'll pay you back," no forgetting who owes who.
        </p>
      </section>

      {!CONTRACT_ADDRESS.startsWith("0xYOUR") ? null : (
        <div className="notice">
          Set <code>CONTRACT_ADDRESS</code> in <code>src/contract.js</code> to your
          deployed SplitPay contract address before using this app.
        </div>
      )}

      <main className="layout">
        <form className="new-bill" onSubmit={handleCreate}>
          <div className="panel-label">NEW BILL</div>
          <input
            className="desc-input"
            placeholder="What was it for? (e.g. Dinner at Osu)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="rows">
            <div className="row row-head">
              <span>FRIEND'S WALLET</span>
              <span>THEIR SHARE (USDC)</span>
              <span />
            </div>
            {rows.map((row, idx) => (
              <ParticipantRow
                key={idx}
                row={row}
                onChange={(r) => updateRow(idx, r)}
                onRemove={() => removeRow(idx)}
                removable={rows.length > 1}
              />
            ))}
          </div>

          <button type="button" className="add-row-btn" onClick={addRow}>
            + Add friend
          </button>

          <div className="new-bill-footer">
            <div className="total-preview">
              <span>Total</span>
              <span className="mono">{total.toFixed(2)} USDC</span>
            </div>
            <button className="create-btn" type="submit" disabled={!account || creating}>
              {creating ? "Recording on Arc…" : "Create bill"}
            </button>
          </div>
        </form>

        <div className="bills">
          <div className="panel-label">YOUR BILLS {loading && "· loading…"}</div>
          {bills.length === 0 && !loading && (
            <div className="empty">No bills yet. Create one, or wait for a friend to add you.</div>
          )}
          <div className="receipt-grid">
            {bills.map((bill) => (
              <ReceiptCardWrapper key={bill.id} bill={bill} account={account} getContracts={getContracts} loadBills={loadBills} />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

function ReceiptCardWrapper({ bill, account, getContracts, loadBills }) {
  const [contracts, setContracts] = useState({});
  useEffect(() => {
    getContracts().then(setContracts);
  }, [getContracts]);
  if (!contracts.splitPayContract) return null;
  return (
    <ReceiptCard
      bill={bill}
      account={account}
      splitPayContract={contracts.splitPayContract}
      usdcContract={contracts.usdcContract}
      onSettled={loadBills}
    />
  );
}
