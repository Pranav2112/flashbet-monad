// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * ███████╗██╗      █████╗ ███████╗██╗  ██╗██████╗ ███████╗████████╗
 * ██╔════╝██║     ██╔══██╗██╔════╝██║  ██║██╔══██╗██╔════╝╚══██╔══╝
 * █████╗  ██║     ███████║███████╗███████║██████╔╝█████╗     ██║
 * ██╔══╝  ██║     ██╔══██║╚════██║██╔══██║██╔══██╗██╔══╝     ██║
 * ██║     ███████╗██║  ██║███████║██║  ██║██████╔╝███████╗   ██║
 * ╚═╝     ╚══════╝╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═════╝ ╚══════╝   ╚═╝
 *
 * @title   BetMarket
 * @author  FlashBet Protocol
 * @notice  Core parimutuel betting engine for live sports micro-markets.
 *
 * @dev HOW IT WORKS (Parimutuel model)
 * ─────────────────────────────────────
 * 1. Oracle creates a Market (e.g. "Will Brazil score this penalty?")
 * 2. Users send MON to placeBet(betId, isYes) within the time window
 * 3. Oracle resolves the market with the true outcome
 * 4. Winners call claimWinnings() to pull their proportional share
 *
 * PAYOUT MATH
 * ───────────
 *   totalPool  = totalYes + totalNo
 *   fee        = totalPool × feeBps / 10000
 *   netPool    = totalPool - fee
 *   userPayout = userStake × netPool / winningSideTotal
 *
 * SECURITY PROPERTIES
 * ───────────────────
 *   ✓ ReentrancyGuard on all value-transfer functions
 *   ✓ Checks-Effects-Interactions pattern throughout
 *   ✓ Pull payment (users withdraw — contract never pushes)
 *   ✓ Emergency pause via Pausable
 *   ✓ Resolution grace period → auto-cancellable if oracle silent
 *   ✓ Platform fee hard-capped at 5%
 *   ✓ Fuzz-tested payout math
 *
 * MONAD PARALLEL EXECUTION NOTE
 * ──────────────────────────────
 * Storage slots are isolated per betId. Independent markets can be
 * created and resolved in parallel without state contention.
 * Only concurrent bets on the SAME betId share storage — Monad's
 * optimistic parallel execution handles re-execution automatically.
 */

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Pausable}         from "@openzeppelin/contracts/utils/Pausable.sol";
import {Ownable}          from "@openzeppelin/contracts/access/Ownable.sol";

contract BetMarket is ReentrancyGuard, Pausable, Ownable {

    // ─────────────────────────────────────────────────────────────────────
    // CONSTANTS
    // ─────────────────────────────────────────────────────────────────────

    uint256 public constant MAX_FEE_BPS      = 500;   // 5% max fee
    uint256 public constant MIN_BET_AMOUNT   = 1e15;  // 0.001 MON minimum
    uint256 public constant MIN_DURATION     = 20;    // 20 seconds minimum window
    uint256 public constant MAX_DURATION     = 300;   // 5 minutes maximum window
    uint256 public constant RESOLUTION_GRACE = 600;   // 10 min oracle grace period

    // ─────────────────────────────────────────────────────────────────────
    // TYPES
    // ─────────────────────────────────────────────────────────────────────

    enum Status {
        Open,       // accepting bets
        Closed,     // window passed, awaiting resolution
        Resolved,   // outcome set — claims open
        Cancelled   // oracle missed grace — full refunds available
    }

    struct Market {
        uint256 id;
        string  question;       // "Will France score this penalty?"
        string  eventType;      // "PENALTY" | "CORNER" | "FREEKICK"
        string  teamName;       // team that triggered the event
        uint256 matchId;        // off-chain match ID
        uint32  elapsed;        // match minute when event fired
        uint256 closesAt;       // unix ts — betting window closes
        uint256 resolvesBy;     // closesAt + RESOLUTION_GRACE
        uint256 totalYes;       // MON staked on YES
        uint256 totalNo;        // MON staked on NO
        bool    outcome;        // true = YES won
        Status  status;
    }

    // ─────────────────────────────────────────────────────────────────────
    // STATE
    // ─────────────────────────────────────────────────────────────────────

    uint256 public feeBps;
    uint256 public accruedFees;
    uint256 public betCount;
    address public oracleManager;

    mapping(uint256 => Market)                            public markets;
    mapping(uint256 => mapping(address => uint256))       public yesStakes;
    mapping(uint256 => mapping(address => uint256))       public noStakes;
    mapping(uint256 => mapping(address => bool))          public hasClaimed;
    mapping(uint256 => uint256[])                         public matchBets;

    // ─────────────────────────────────────────────────────────────────────
    // EVENTS
    // ─────────────────────────────────────────────────────────────────────

    event MarketCreated(
        uint256 indexed betId,
        uint256 indexed matchId,
        string  question,
        string  eventType,
        string  teamName,
        uint32  elapsed,
        uint256 closesAt
    );
    event BetPlaced(
        uint256 indexed betId,
        address indexed bettor,
        bool    isYes,
        uint256 amount,
        uint256 newTotalYes,
        uint256 newTotalNo
    );
    event MarketResolved(uint256 indexed betId, bool outcome, uint256 totalPool, uint256 fee);
    event WinningsClaimed(uint256 indexed betId, address indexed bettor, uint256 payout);
    event BetRefunded(uint256 indexed betId, address indexed bettor, uint256 amount);
    event MarketCancelled(uint256 indexed betId);
    event OracleManagerUpdated(address indexed prev, address indexed next);
    event FeeBpsUpdated(uint256 prev, uint256 next);
    event FeesSwept(address indexed to, uint256 amount);

    // ─────────────────────────────────────────────────────────────────────
    // MODIFIERS
    // ─────────────────────────────────────────────────────────────────────

    modifier onlyOracle() {
        require(msg.sender == oracleManager, "BetMarket: not oracle");
        _;
    }

    // ─────────────────────────────────────────────────────────────────────
    // CONSTRUCTOR
    // ─────────────────────────────────────────────────────────────────────

    constructor(
        address _owner,
        address _oracleManager,
        uint256 _feeBps
    ) Ownable(_owner) {
        require(_oracleManager != address(0), "BetMarket: zero oracle");
        require(_feeBps <= MAX_FEE_BPS,       "BetMarket: fee too high");
        oracleManager = _oracleManager;
        feeBps        = _feeBps;
    }

    // ─────────────────────────────────────────────────────────────────────
    // ORACLE — CREATE MARKET
    // ─────────────────────────────────────────────────────────────────────

    /**
     * @notice Create a live betting market. Called by oracle when a
     *         bet-worthy event fires (penalty, corner, freekick).
     */
    function createMarket(
        string  calldata question,
        string  calldata eventType,
        string  calldata teamName,
        uint256          matchId,
        uint32           elapsed,
        uint256          duration
    )
        external
        onlyOracle
        whenNotPaused
        returns (uint256 betId)
    {
        // ── Checks ────────────────────────────────────────────────────
        require(bytes(question).length  > 0,  "BetMarket: empty question");
        require(bytes(eventType).length > 0,  "BetMarket: empty eventType");
        require(duration >= MIN_DURATION,     "BetMarket: duration too short");
        require(duration <= MAX_DURATION,     "BetMarket: duration too long");

        // ── Effects ───────────────────────────────────────────────────
        betId = betCount++;

        uint256 closesAt   = block.timestamp + duration;
        uint256 resolvesBy = closesAt + RESOLUTION_GRACE;

        markets[betId] = Market({
            id:         betId,
            question:   question,
            eventType:  eventType,
            teamName:   teamName,
            matchId:    matchId,
            elapsed:    elapsed,
            closesAt:   closesAt,
            resolvesBy: resolvesBy,
            totalYes:   0,
            totalNo:    0,
            outcome:    false,
            status:     Status.Open
        });

        matchBets[matchId].push(betId);

        emit MarketCreated(betId, matchId, question, eventType, teamName, elapsed, closesAt);
    }

    // ─────────────────────────────────────────────────────────────────────
    // USER — PLACE BET
    // ─────────────────────────────────────────────────────────────────────

    /**
     * @notice Bet YES or NO on an open market.
     *         Send MON as msg.value (minimum 0.001 MON).
     */
    function placeBet(uint256 betId, bool isYes)
        external
        payable
        nonReentrant
        whenNotPaused
    {
        // ── Checks ────────────────────────────────────────────────────
        Market storage m = markets[betId];
        require(m.status == Status.Open,      "BetMarket: market not open");
        require(block.timestamp < m.closesAt, "BetMarket: window closed");
        require(msg.value >= MIN_BET_AMOUNT,  "BetMarket: below minimum");

        // ── Effects ───────────────────────────────────────────────────
        if (isYes) {
            unchecked { m.totalYes += msg.value; }
            unchecked { yesStakes[betId][msg.sender] += msg.value; }
        } else {
            unchecked { m.totalNo  += msg.value; }
            unchecked { noStakes[betId][msg.sender]  += msg.value; }
        }

        emit BetPlaced(betId, msg.sender, isYes, msg.value, m.totalYes, m.totalNo);

        // ── Interactions ──────────────────────────────────────────────
        // None — pure storage write. Safe for parallel execution.
    }

    // ─────────────────────────────────────────────────────────────────────
    // ORACLE — RESOLVE MARKET
    // ─────────────────────────────────────────────────────────────────────

    /**
     * @notice Set the outcome of a market. Must be called before resolvesBy.
     */
    function resolveMarket(uint256 betId, bool outcome)
        external
        onlyOracle
        nonReentrant
    {
        // ── Checks ────────────────────────────────────────────────────
        Market storage m = markets[betId];
        require(
            m.status == Status.Open || m.status == Status.Closed,
            "BetMarket: already finalised"
        );
        require(
            block.timestamp <= m.resolvesBy,
            "BetMarket: resolution window expired"
        );

        // ── Effects ───────────────────────────────────────────────────
        m.outcome = outcome;
        m.status  = Status.Resolved;

        uint256 totalPool = m.totalYes + m.totalNo;
        uint256 fee       = totalPool > 0 ? (totalPool * feeBps) / 10_000 : 0;
        if (fee > 0) {
            unchecked { accruedFees += fee; }
        }

        emit MarketResolved(betId, outcome, totalPool, fee);

        // ── Interactions ──────────────────────────────────────────────
        // None — pull payment. Users claim their own winnings.
    }

    // ─────────────────────────────────────────────────────────────────────
    // USER — CLAIM WINNINGS
    // ─────────────────────────────────────────────────────────────────────

    /**
     * @notice Pull your winnings from a resolved market.
     *
     * @dev CEI pattern strictly followed:
     *      hasClaimed set to TRUE before any external call.
     */
    function claimWinnings(uint256 betId)
        external
        nonReentrant
    {
        // ── Checks ────────────────────────────────────────────────────
        Market storage m = markets[betId];
        require(m.status == Status.Resolved,       "BetMarket: not resolved");
        require(!hasClaimed[betId][msg.sender],    "BetMarket: already claimed");

        uint256 userStake;
        uint256 winningSideTotal;

        if (m.outcome) {
            userStake        = yesStakes[betId][msg.sender];
            winningSideTotal = m.totalYes;
        } else {
            userStake        = noStakes[betId][msg.sender];
            winningSideTotal = m.totalNo;
        }

        require(userStake > 0,        "BetMarket: no winning stake");
        require(winningSideTotal > 0, "BetMarket: empty winning side");

        // ── Effects — MUST happen before external call ────────────────
        hasClaimed[betId][msg.sender] = true;

        uint256 totalPool = m.totalYes + m.totalNo;
        uint256 fee       = (totalPool * feeBps) / 10_000;
        uint256 netPool   = totalPool - fee;
        uint256 payout    = (userStake * netPool) / winningSideTotal;

        require(payout > 0, "BetMarket: zero payout");

        emit WinningsClaimed(betId, msg.sender, payout);

        // ── Interactions ──────────────────────────────────────────────
        (bool ok, ) = msg.sender.call{value: payout}("");
        require(ok, "BetMarket: transfer failed");
    }

    // ─────────────────────────────────────────────────────────────────────
    // CANCELLATION — if oracle misses resolution window
    // ─────────────────────────────────────────────────────────────────────

    /// @notice Anyone can trigger cancellation after grace period expires.
    function triggerCancel(uint256 betId) external {
        Market storage m = markets[betId];
        require(
            m.status == Status.Open || m.status == Status.Closed,
            "BetMarket: already finalised"
        );
        require(
            block.timestamp > m.resolvesBy,
            "BetMarket: grace period still active"
        );
        m.status = Status.Cancelled;
        emit MarketCancelled(betId);
    }

    /// @notice Refund full stake from a cancelled market.
    function refundStake(uint256 betId) external nonReentrant {
        // ── Checks ────────────────────────────────────────────────────
        Market storage m = markets[betId];
        require(m.status == Status.Cancelled,    "BetMarket: not cancelled");
        require(!hasClaimed[betId][msg.sender],  "BetMarket: already refunded");

        uint256 refund = yesStakes[betId][msg.sender]
                       + noStakes[betId][msg.sender];
        require(refund > 0, "BetMarket: nothing to refund");

        // ── Effects ───────────────────────────────────────────────────
        hasClaimed[betId][msg.sender] = true;
        emit BetRefunded(betId, msg.sender, refund);

        // ── Interactions ──────────────────────────────────────────────
        (bool ok, ) = msg.sender.call{value: refund}("");
        require(ok, "BetMarket: refund failed");
    }

    // ─────────────────────────────────────────────────────────────────────
    // ADMIN
    // ─────────────────────────────────────────────────────────────────────

    function setOracleManager(address _new) external onlyOwner {
        require(_new != address(0), "BetMarket: zero address");
        emit OracleManagerUpdated(oracleManager, _new);
        oracleManager = _new;
    }

    function setFeeBps(uint256 _feeBps) external onlyOwner {
        require(_feeBps <= MAX_FEE_BPS, "BetMarket: fee too high");
        emit FeeBpsUpdated(feeBps, _feeBps);
        feeBps = _feeBps;
    }

    function sweepFees() external onlyOwner nonReentrant {
        uint256 amount = accruedFees;
        require(amount > 0, "BetMarket: no fees");
        accruedFees = 0;
        emit FeesSwept(owner(), amount);
        (bool ok, ) = owner().call{value: amount}("");
        require(ok, "BetMarket: sweep failed");
    }

    function pause()   external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    // ─────────────────────────────────────────────────────────────────────
    // VIEW HELPERS
    // ─────────────────────────────────────────────────────────────────────

    function getMarket(uint256 betId) external view returns (Market memory) {
        return markets[betId];
    }

    function getUserPosition(uint256 betId, address user)
        external view
        returns (uint256 yes, uint256 no, bool claimed)
    {
        return (yesStakes[betId][user], noStakes[betId][user], hasClaimed[betId][user]);
    }

    /**
     * @notice Live odds preview — used by frontend to display dynamic odds.
     * @return payout    Expected payout for the given stake
     * @return oddsX100  Odds * 100 (e.g. 196 = 1.96x)
     */
    function quotePayout(uint256 betId, bool isYes, uint256 stakeAmt)
        external view
        returns (uint256 payout, uint256 oddsX100)
    {
        Market storage m = markets[betId];
        uint256 yesPool  = m.totalYes + (isYes ? stakeAmt : 0);
        uint256 noPool   = m.totalNo  + (isYes ? 0 : stakeAmt);
        uint256 total    = yesPool + noPool;
        if (total == 0) return (0, 0);
        uint256 fee      = (total * feeBps) / 10_000;
        uint256 netPool  = total - fee;
        uint256 mySide   = isYes ? yesPool : noPool;
        payout           = (stakeAmt * netPool) / mySide;
        oddsX100         = (payout * 100) / stakeAmt;
    }

    function getMatchBets(uint256 matchId) external view returns (uint256[] memory) {
        return matchBets[matchId];
    }

    function isBettingOpen(uint256 betId) external view returns (bool) {
        Market storage m = markets[betId];
        return m.status == Status.Open && block.timestamp < m.closesAt;
    }

    function timeLeft(uint256 betId) external view returns (uint256) {
        Market storage m = markets[betId];
        if (block.timestamp >= m.closesAt) return 0;
        return m.closesAt - block.timestamp;
    }
}
