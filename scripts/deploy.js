const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying SplitPay with account:", deployer.address);

  const SplitPay = await hre.ethers.getContractFactory("SplitPay");
  const splitPay = await SplitPay.deploy();
  await splitPay.waitForDeployment();

  const address = await splitPay.getAddress();
  console.log("SplitPay deployed to:", address);
  console.log("\nAdd this to frontend/src/contract.js as CONTRACT_ADDRESS");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
