const hre = require("hardhat");

function requireEnv(name) {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing ${name}. Add it to contracts/.env or export it before deploy.`);
  }
  return value.trim();
}

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const oracleAddress = process.env.ORACLE_ADDRESS || deployer.address;
  const feeBps = Number(process.env.FEE_BPS || "200");

  if (hre.network.name !== "hardhat") {
    requireEnv("PRIVATE_KEY");
  }

  console.log("===========================================");
  console.log("  FlashBet Protocol - Deploying");
  console.log("===========================================");
  console.log("Network :", hre.network.name);
  console.log("Deployer:", deployer.address);
  console.log("Oracle  :", oracleAddress);
  console.log("Fee BPS :", feeBps);
  console.log("");

  const BetMarket = await hre.ethers.getContractFactory("BetMarket");
  const MatchRegistry = await hre.ethers.getContractFactory("MatchRegistry");
  const OracleManager = await hre.ethers.getContractFactory("OracleManager");

  const betMarket = await BetMarket.deploy(deployer.address, deployer.address, feeBps);
  await betMarket.waitForDeployment();
  console.log("BetMarket     :", await betMarket.getAddress());

  const registry = await MatchRegistry.deploy(deployer.address, deployer.address);
  await registry.waitForDeployment();
  console.log("MatchRegistry :", await registry.getAddress());

  const oracleManager = await OracleManager.deploy(
    deployer.address,
    oracleAddress,
    await betMarket.getAddress(),
    await registry.getAddress()
  );
  await oracleManager.waitForDeployment();
  console.log("OracleManager :", await oracleManager.getAddress());

  await (await betMarket.setOracleManager(await oracleManager.getAddress())).wait();
  await (await registry.setDataFeeder(await oracleManager.getAddress())).wait();

  console.log("");
  console.log("Wiring complete");
  console.log("");
  console.log("Copy these into backend/.env:");
  console.log(`BET_MARKET_ADDRESS=${await betMarket.getAddress()}`);
  console.log(`MATCH_REGISTRY_ADDRESS=${await registry.getAddress()}`);
  console.log(`ORACLE_MANAGER_ADDRESS=${await oracleManager.getAddress()}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
