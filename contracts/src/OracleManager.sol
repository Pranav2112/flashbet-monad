// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title  OracleManager
 * @author FlashBet Protocol
 * @notice Single entry point for all oracle operations.
 *         Your backend wallet calls ONLY this contract.
 *
 * @dev Responsibilities:
 *  1. Atomic market creation — creates bet AND records event in one tx
 *  2. Market resolution — sets outcome on BetMarket
 *  3. Dispute window — owner can overturn wrong resolution within 60s
 *     (handles VAR goal reversals in live football)
 *  4. Full resolution history on-chain for auditability
 *
 * Upgrade path:
 *  v1 (now)  — single backend signer
 *  v2        — 2-of-3 multisig (you + Chainlink + Sportradar adapter)
 *  v3        — fully decentralised UMA/Chainlink oracle resolution
 */

import {Ownable}         from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IBetMarket {
    function createMarket(
        string  calldata question,
        string  calldata eventType,
        string  calldata teamName,
        uint256          matchId,
        uint32           elapsed,
        uint256          duration
    ) external returns (uint256 betId);

    function resolveMarket(uint256 betId, bool outcome) external;
}

interface IMatchRegistry {
    function registerMatch(
        string  calldata homeTeam,
        string  calldata awayTeam,
        string  calldata competition,
        string  calldata country,
        uint256          kickoffTime
    ) external returns (uint256 matchId);

    function updateMatchStatus(uint256 matchId, uint8 newStatus) external;

    function updateScore(
        uint256 matchId,
        uint8   homeScore,
        uint8   awayScore,
        uint8   elapsed,
        uint8   half
    ) external;

    function recordEvent(
        uint256 matchId,
        uint32  elapsed,
        string  calldata eventType,
        string  calldata teamName,
        string  calldata playerName,
        string  calldata detail,
        bool    isBetTrigger,
        uint256 betId
    ) external;
}

contract OracleManager is Ownable, ReentrancyGuard {

    // ─────────────────────────────────────────────────────────────────────
    // CONSTANTS
    // ─────────────────────────────────────────────────────────────────────

    /// @notice VAR dispute window — 60s after resolution to overturn.
    uint256 public constant DISPUTE_WINDOW = 60;

    // ─────────────────────────────────────────────────────────────────────
    // STATE
    // ─────────────────────────────────────────────────────────────────────

    IBetMarket     public betMarket;
    IMatchRegistry public matchRegistry;
    address        public primaryOracle;
    address        public secondaryOracle;

    struct ResolutionRecord {
        uint256 betId;
        bool    outcome;
        uint256 resolvedAt;
        address resolvedBy;
        bool    disputed;
        bool    overturned;
    }

    mapping(uint256 => ResolutionRecord) public resolutions;

    // ─────────────────────────────────────────────────────────────────────
    // EVENTS
    // ─────────────────────────────────────────────────────────────────────

    event MarketCreatedViaOracle(
        uint256 indexed betId,
        uint256 indexed matchId,
        string  eventType,
        string  teamName,
        uint32  elapsed
    );
    event MarketResolvedViaOracle(uint256 indexed betId, bool outcome, address resolvedBy);
    event ResolutionDisputed(uint256 indexed betId, address by);
    event ResolutionOverturned(uint256 indexed betId, bool newOutcome);
    event MatchRegisteredViaOracle(uint256 indexed matchId, string homeTeam, string awayTeam);
    event OracleUpdated(address indexed prev, address indexed next, bool isPrimary);

    // ─────────────────────────────────────────────────────────────────────
    // MODIFIERS
    // ─────────────────────────────────────────────────────────────────────

    modifier onlyOracle() {
        require(
            msg.sender == primaryOracle || msg.sender == secondaryOracle,
            "OracleManager: not oracle"
        );
        _;
    }

    // ─────────────────────────────────────────────────────────────────────
    // CONSTRUCTOR
    // ─────────────────────────────────────────────────────────────────────

    constructor(
        address _owner,
        address _primaryOracle,
        address _betMarket,
        address _matchRegistry
    ) Ownable(_owner) {
        require(_primaryOracle != address(0), "OracleManager: zero oracle");
        require(_betMarket     != address(0), "OracleManager: zero betMarket");
        require(_matchRegistry != address(0), "OracleManager: zero registry");

        primaryOracle = _primaryOracle;
        betMarket     = IBetMarket(_betMarket);
        matchRegistry = IMatchRegistry(_matchRegistry);
    }

    // ─────────────────────────────────────────────────────────────────────
    // ORACLE — MATCH MANAGEMENT
    // ─────────────────────────────────────────────────────────────────────

    /// @notice Register a match on-chain before it starts.
    function registerMatch(
        string  calldata homeTeam,
        string  calldata awayTeam,
        string  calldata competition,
        string  calldata country,
        uint256          kickoffTime
    )
        external
        onlyOracle
        returns (uint256 matchId)
    {
        matchId = matchRegistry.registerMatch(homeTeam, awayTeam, competition, country, kickoffTime);
        emit MatchRegisteredViaOracle(matchId, homeTeam, awayTeam);
    }

    /// @notice Update match status (Live, HalfTime, Finished…).
    function updateMatchStatus(uint256 matchId, uint8 newStatus) external onlyOracle {
        matchRegistry.updateMatchStatus(matchId, newStatus);
    }

    /// @notice Push a live score update.
    function updateScore(
        uint256 matchId,
        uint8   homeScore,
        uint8   awayScore,
        uint8   elapsed,
        uint8   half
    ) external onlyOracle {
        matchRegistry.updateScore(matchId, homeScore, awayScore, elapsed, half);
    }

    // ─────────────────────────────────────────────────────────────────────
    // ORACLE — MARKET CREATION (ATOMIC)
    // ─────────────────────────────────────────────────────────────────────

    /**
     * @notice MAIN FUNCTION — called by backend when penalty/corner/freekick fires.
     *         Creates a BetMarket AND records the event atomically in one tx.
     */
    function createMarketAndRecord(
        string  calldata question,
        string  calldata eventType,
        string  calldata teamName,
        uint256          matchId,
        uint32           elapsed,
        uint256          duration,
        string  calldata playerName,
        string  calldata detail
    )
        external
        onlyOracle
        returns (uint256 betId)
    {
        // Create the betting market
        betId = betMarket.createMarket(
            question, eventType, teamName, matchId, elapsed, duration
        );

        // Record in match history (linked to bet)
        matchRegistry.recordEvent(
            matchId, elapsed, eventType, teamName,
            playerName, detail,
            true, betId
        );

        emit MarketCreatedViaOracle(betId, matchId, eventType, teamName, elapsed);
    }

    /// @notice Record a non-bet event (goal, yellow card, substitution).
    function recordMatchEvent(
        uint256 matchId,
        uint32  elapsed,
        string  calldata eventType,
        string  calldata teamName,
        string  calldata playerName,
        string  calldata detail
    ) external onlyOracle {
        matchRegistry.recordEvent(
            matchId, elapsed, eventType,
            teamName, playerName, detail,
            false, 0
        );
    }

    // ─────────────────────────────────────────────────────────────────────
    // ORACLE — RESOLUTION
    // ─────────────────────────────────────────────────────────────────────

    /// @notice Resolve a bet market with the true outcome.
    function resolveMarket(uint256 betId, bool outcome)
        external
        onlyOracle
        nonReentrant
    {
        resolutions[betId] = ResolutionRecord({
            betId:      betId,
            outcome:    outcome,
            resolvedAt: block.timestamp,
            resolvedBy: msg.sender,
            disputed:   false,
            overturned: false
        });

        betMarket.resolveMarket(betId, outcome);
        emit MarketResolvedViaOracle(betId, outcome, msg.sender);
    }

    // ─────────────────────────────────────────────────────────────────────
    // OWNER — DISPUTE (VAR window)
    // ─────────────────────────────────────────────────────────────────────

    /**
     * @notice Overturn a resolution within DISPUTE_WINDOW seconds.
     *         Use this when VAR reverses a goal that already resolved a bet.
     */
    function disputeResolution(uint256 betId, bool newOutcome)
        external
        onlyOwner
        nonReentrant
    {
        ResolutionRecord storage r = resolutions[betId];
        require(r.resolvedAt > 0,                                  "OracleManager: not resolved");
        require(!r.disputed,                                       "OracleManager: already disputed");
        require(block.timestamp <= r.resolvedAt + DISPUTE_WINDOW,  "OracleManager: window expired");

        r.disputed = true;
        emit ResolutionDisputed(betId, msg.sender);

        if (newOutcome != r.outcome) {
            r.overturned = true;
            r.outcome    = newOutcome;
            betMarket.resolveMarket(betId, newOutcome);
            emit ResolutionOverturned(betId, newOutcome);
        }
    }

    // ─────────────────────────────────────────────────────────────────────
    // ADMIN
    // ─────────────────────────────────────────────────────────────────────

    function setPrimaryOracle(address _new) external onlyOwner {
        require(_new != address(0));
        emit OracleUpdated(primaryOracle, _new, true);
        primaryOracle = _new;
    }

    function setSecondaryOracle(address _new) external onlyOwner {
        emit OracleUpdated(secondaryOracle, _new, false);
        secondaryOracle = _new;
    }

    function setBetMarket(address _new) external onlyOwner {
        require(_new != address(0));
        betMarket = IBetMarket(_new);
    }

    function setMatchRegistry(address _new) external onlyOwner {
        require(_new != address(0));
        matchRegistry = IMatchRegistry(_new);
    }
}
