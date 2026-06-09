// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {BetMarket}        from "../src/BetMarket.sol";
import {MatchRegistry}    from "../src/MatchRegistry.sol";
import {OracleManager}    from "../src/OracleManager.sol";

/**
 * @notice Deploy all FlashBet contracts to Monad testnet.
 *
 * Run:
 *   cd contracts
 *   forge script script/Deploy.s.sol \
 *     --rpc-url https://testnet-rpc.monad.xyz \
 *     --private-key $PRIVATE_KEY \
 *     --broadcast -vvvv
 */
contract DeployFlashBet is Script {

    function run() external {
        uint256 deployerKey  = vm.envUint("PRIVATE_KEY");
        address deployerAddr = vm.addr(deployerKey);
        address oracleAddr   = vm.envAddress("ORACLE_ADDRESS");
        uint256 feeBps       = vm.envUint("FEE_BPS");

        console2.log("===========================================");
        console2.log("  FlashBet Protocol — Deploying to Monad");
        console2.log("===========================================");
        console2.log("Deployer :", deployerAddr);
        console2.log("Oracle   :", oracleAddr);
        console2.log("Fee BPS  :", feeBps);
        console2.log("Chain ID :", block.chainid);
        console2.log("");

        vm.startBroadcast(deployerKey);

        // 1. Deploy BetMarket (temp oracle = deployer, updated below)
        BetMarket betMarket = new BetMarket(deployerAddr, deployerAddr, feeBps);
        console2.log("BetMarket     :", address(betMarket));

        // 2. Deploy MatchRegistry (temp feeder = deployer, updated below)
        MatchRegistry registry = new MatchRegistry(deployerAddr, deployerAddr);
        console2.log("MatchRegistry :", address(registry));

        // 3. Deploy OracleManager
        OracleManager oracleMgr = new OracleManager(
            deployerAddr, oracleAddr,
            address(betMarket), address(registry)
        );
        console2.log("OracleManager :", address(oracleMgr));

        // 4. Wire: point both contracts to OracleManager
        betMarket.setOracleManager(address(oracleMgr));
        registry.setDataFeeder(address(oracleMgr));
        console2.log("");
        console2.log("Wiring complete ✓");

        vm.stopBroadcast();

        console2.log("");
        console2.log("===========================================");
        console2.log("  Copy these into backend/.env");
        console2.log("===========================================");
        console2.log("BET_MARKET_ADDRESS=",     address(betMarket));
        console2.log("MATCH_REGISTRY_ADDRESS=",  address(registry));
        console2.log("ORACLE_MANAGER_ADDRESS=",  address(oracleMgr));
    }
}
