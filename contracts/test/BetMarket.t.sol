// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {BetMarket}      from "../src/BetMarket.sol";

contract BetMarketTest is Test {

    // ── Actors ────────────────────────────────────────────────────────────
    address owner    = makeAddr("owner");
    address oracle   = makeAddr("oracle");
    address alice    = makeAddr("alice");
    address bob      = makeAddr("bob");
    address carol    = makeAddr("carol");

    BetMarket public market;

    uint256 constant FEE_BPS  = 200;
    uint256 constant MATCH_ID = 42;
    uint256 constant DURATION = 60;

    function setUp() public {
        vm.prank(owner);
        market = new BetMarket(owner, oracle, FEE_BPS);
        vm.deal(alice, 100 ether);
        vm.deal(bob,   100 ether);
        vm.deal(carol, 100 ether);
    }

    // ─────────────────────────────────────────────────────────────────────
    // HELPERS
    // ─────────────────────────────────────────────────────────────────────

    function _createMarket() internal returns (uint256 betId) {
        vm.prank(oracle);
        betId = market.createMarket(
            "Will France score this penalty?",
            "PENALTY", "France", MATCH_ID, 45, DURATION
        );
    }

    function _createResolved(bool outcome) internal returns (uint256 betId) {
        betId = _createMarket();
        vm.prank(alice); market.placeBet{value: 1 ether}(betId, true);
        vm.prank(bob);   market.placeBet{value: 1 ether}(betId, false);
        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(oracle); market.resolveMarket(betId, outcome);
    }

    // ─────────────────────────────────────────────────────────────────────
    // CONSTRUCTION
    // ─────────────────────────────────────────────────────────────────────

    function test_constructor() public view {
        assertEq(market.feeBps(),        FEE_BPS);
        assertEq(market.oracleManager(), oracle);
        assertEq(market.owner(),         owner);
        assertEq(market.betCount(),      0);
    }

    function test_constructor_revertZeroOracle() public {
        vm.expectRevert("BetMarket: zero oracle");
        new BetMarket(owner, address(0), FEE_BPS);
    }

    function test_constructor_revertFeeTooHigh() public {
        vm.expectRevert("BetMarket: fee too high");
        new BetMarket(owner, oracle, 501);
    }

    // ─────────────────────────────────────────────────────────────────────
    // MARKET CREATION
    // ─────────────────────────────────────────────────────────────────────

    function test_createMarket_happy() public {
        uint256 betId = _createMarket();
        assertEq(betId, 0);
        assertEq(market.betCount(), 1);
        BetMarket.Market memory m = market.getMarket(0);
        assertEq(m.matchId, MATCH_ID);
        assertEq(m.elapsed, 45);
        assertEq(uint8(m.status), uint8(BetMarket.Status.Open));
    }

    function test_createMarket_revertNonOracle() public {
        vm.prank(alice);
        vm.expectRevert("BetMarket: not oracle");
        market.createMarket("Q","CORNER","T",1,1,60);
    }

    function test_createMarket_revertShortDuration() public {
        vm.prank(oracle);
        vm.expectRevert("BetMarket: duration too short");
        market.createMarket("Q","CORNER","T",1,1,19);
    }

    function test_createMarket_revertLongDuration() public {
        vm.prank(oracle);
        vm.expectRevert("BetMarket: duration too long");
        market.createMarket("Q","CORNER","T",1,1,301);
    }

    function test_createMarket_revertEmptyQuestion() public {
        vm.prank(oracle);
        vm.expectRevert("BetMarket: empty question");
        market.createMarket("","CORNER","T",1,1,60);
    }

    // ─────────────────────────────────────────────────────────────────────
    // PLACE BET
    // ─────────────────────────────────────────────────────────────────────

    function test_placeBet_yes() public {
        uint256 betId = _createMarket();
        vm.prank(alice);
        market.placeBet{value: 1 ether}(betId, true);
        BetMarket.Market memory m = market.getMarket(betId);
        assertEq(m.totalYes, 1 ether);
        assertEq(m.totalNo,  0);
    }

    function test_placeBet_accumulates() public {
        uint256 betId = _createMarket();
        vm.startPrank(alice);
        market.placeBet{value: 0.5 ether}(betId, true);
        market.placeBet{value: 0.5 ether}(betId, true);
        vm.stopPrank();
        (uint256 yes,,) = market.getUserPosition(betId, alice);
        assertEq(yes, 1 ether);
    }

    function test_placeBet_revertWindowClosed() public {
        uint256 betId = _createMarket();
        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(alice);
        vm.expectRevert("BetMarket: window closed");
        market.placeBet{value: 1 ether}(betId, true);
    }

    function test_placeBet_revertBelowMinimum() public {
        uint256 betId = _createMarket();
        vm.prank(alice);
        vm.expectRevert("BetMarket: below minimum");
        market.placeBet{value: 1e14}(betId, true);
    }

    // ─────────────────────────────────────────────────────────────────────
    // RESOLUTION
    // ─────────────────────────────────────────────────────────────────────

    function test_resolveMarket_setsOutcome() public {
        uint256 betId = _createMarket();
        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(oracle);
        market.resolveMarket(betId, true);
        BetMarket.Market memory m = market.getMarket(betId);
        assertEq(uint8(m.status), uint8(BetMarket.Status.Resolved));
        assertTrue(m.outcome);
    }

    function test_resolveMarket_revertNonOracle() public {
        uint256 betId = _createMarket();
        vm.prank(alice);
        vm.expectRevert("BetMarket: not oracle");
        market.resolveMarket(betId, true);
    }

    function test_resolveMarket_revertGraceExpired() public {
        uint256 betId = _createMarket();
        vm.warp(block.timestamp + DURATION + market.RESOLUTION_GRACE() + 1);
        vm.prank(oracle);
        vm.expectRevert("BetMarket: resolution window expired");
        market.resolveMarket(betId, true);
    }

    // ─────────────────────────────────────────────────────────────────────
    // PAYOUT MATH
    // ─────────────────────────────────────────────────────────────────────

    function test_claim_yesWins_correctPayout() public {
        // Alice 1 ETH YES | Bob 1 ETH NO
        // Pool=2, fee=0.04, net=1.96 → Alice gets 1.96
        uint256 betId = _createResolved(true);
        uint256 before = alice.balance;
        vm.prank(alice);
        market.claimWinnings(betId);
        assertEq(alice.balance - before, 1.96 ether);
    }

    function test_claim_noWins_correctPayout() public {
        uint256 betId = _createResolved(false);
        uint256 before = bob.balance;
        vm.prank(bob);
        market.claimWinnings(betId);
        assertEq(bob.balance - before, 1.96 ether);
    }

    function test_claim_multipleWinners_proportional() public {
        uint256 betId = _createMarket();
        // Alice: 1 ETH YES | Bob: 1 ETH YES | Carol: 2 ETH NO
        // Pool=4, fee=0.08, net=3.92
        // YES side=2 → Alice=1/2*3.92=1.96, Bob=1/2*3.92=1.96
        vm.prank(alice); market.placeBet{value: 1 ether}(betId, true);
        vm.prank(bob);   market.placeBet{value: 1 ether}(betId, true);
        vm.prank(carol); market.placeBet{value: 2 ether}(betId, false);
        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(oracle); market.resolveMarket(betId, true);

        uint256 aBefore = alice.balance;
        uint256 bBefore = bob.balance;
        vm.prank(alice); market.claimWinnings(betId);
        vm.prank(bob);   market.claimWinnings(betId);

        assertEq(alice.balance - aBefore, 1.96 ether);
        assertEq(bob.balance   - bBefore, 1.96 ether);
    }

    function test_claim_revertDoubleClaim() public {
        uint256 betId = _createResolved(true);
        vm.prank(alice); market.claimWinnings(betId);
        vm.prank(alice);
        vm.expectRevert("BetMarket: already claimed");
        market.claimWinnings(betId);
    }

    function test_claim_revertLoser() public {
        uint256 betId = _createResolved(true); // YES wins
        vm.prank(bob); // Bob bet NO
        vm.expectRevert("BetMarket: no winning stake");
        market.claimWinnings(betId);
    }

    // ─────────────────────────────────────────────────────────────────────
    // CANCELLATION
    // ─────────────────────────────────────────────────────────────────────

    function test_cancel_andRefund() public {
        uint256 betId = _createMarket();
        vm.prank(alice); market.placeBet{value: 1 ether}(betId, true);
        vm.prank(bob);   market.placeBet{value: 2 ether}(betId, false);

        vm.warp(block.timestamp + DURATION + market.RESOLUTION_GRACE() + 1);
        vm.prank(carol); market.triggerCancel(betId);

        uint256 aBefore = alice.balance;
        uint256 bBefore = bob.balance;
        vm.prank(alice); market.refundStake(betId);
        vm.prank(bob);   market.refundStake(betId);

        assertEq(alice.balance - aBefore, 1 ether);
        assertEq(bob.balance   - bBefore, 2 ether);
    }

    function test_cancel_revertDoubleRefund() public {
        uint256 betId = _createMarket();
        vm.prank(alice); market.placeBet{value: 1 ether}(betId, true);
        vm.warp(block.timestamp + DURATION + market.RESOLUTION_GRACE() + 1);
        vm.prank(carol); market.triggerCancel(betId);
        vm.prank(alice); market.refundStake(betId);
        vm.prank(alice);
        vm.expectRevert("BetMarket: already refunded");
        market.refundStake(betId);
    }

    // ─────────────────────────────────────────────────────────────────────
    // QUOTE PAYOUT
    // ─────────────────────────────────────────────────────────────────────

    function test_quotePayout_singleBettor() public {
        uint256 betId = _createMarket();
        // Only bettor → wins everything minus fee → 0.98x
        (uint256 payout, uint256 odds) = market.quotePayout(betId, true, 1 ether);
        assertEq(payout, 0.98 ether);
        assertEq(odds, 98);
    }

    function test_quotePayout_withOpposition() public {
        uint256 betId = _createMarket();
        vm.prank(bob); market.placeBet{value: 1 ether}(betId, false);
        // If Alice bets 1 ETH YES: pool=2, fee=0.04, net=1.96
        // Alice = 1 * 1.96 / 1 = 1.96
        (uint256 payout, uint256 odds) = market.quotePayout(betId, true, 1 ether);
        assertEq(payout, 1.96 ether);
        assertEq(odds, 196);
    }

    // ─────────────────────────────────────────────────────────────────────
    // ADMIN
    // ─────────────────────────────────────────────────────────────────────

    function test_setFeeBps() public {
        vm.prank(owner); market.setFeeBps(300);
        assertEq(market.feeBps(), 300);
    }

    function test_setFeeBps_revertTooHigh() public {
        vm.prank(owner);
        vm.expectRevert("BetMarket: fee too high");
        market.setFeeBps(501);
    }

    function test_sweepFees() public {
        uint256 betId = _createResolved(true);
        vm.prank(alice); market.claimWinnings(betId);
        // fee = 2% of 2 ETH = 0.04 ETH
        uint256 oBefore = owner.balance;
        vm.prank(owner); market.sweepFees();
        assertEq(owner.balance - oBefore, 0.04 ether);
    }

    function test_pause_blocksNewBets() public {
        uint256 betId = _createMarket();
        vm.prank(owner); market.pause();
        vm.prank(alice);
        vm.expectRevert();
        market.placeBet{value: 1 ether}(betId, true);
    }

    // ─────────────────────────────────────────────────────────────────────
    // FUZZ
    // ─────────────────────────────────────────────────────────────────────

    /// @notice Payout must never exceed net pool (no money created from air)
    function testFuzz_payoutNeverExceedsPool(
        uint128 stakeA,
        uint128 stakeB
    ) public {
        vm.assume(stakeA >= 1e15 && stakeA <= 50 ether);
        vm.assume(stakeB >= 1e15 && stakeB <= 50 ether);
        vm.deal(alice, stakeA);
        vm.deal(bob,   stakeB);

        uint256 betId = _createMarket();
        vm.prank(alice); market.placeBet{value: stakeA}(betId, true);
        vm.prank(bob);   market.placeBet{value: stakeB}(betId, false);

        vm.warp(block.timestamp + DURATION + 1);
        vm.prank(oracle); market.resolveMarket(betId, true);

        uint256 pool    = uint256(stakeA) + uint256(stakeB);
        uint256 fee     = (pool * FEE_BPS) / 10_000;
        uint256 netPool = pool - fee;

        uint256 before = alice.balance;
        vm.prank(alice); market.claimWinnings(betId);
        uint256 payout = alice.balance - before;

        assertLe(payout, netPool, "payout exceeds net pool");
    }
}
