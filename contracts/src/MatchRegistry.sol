// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title  MatchRegistry
 * @author FlashBet Protocol
 * @notice On-chain registry of live matches and their event history.
 *         Completely independent from money — pure state and event emission.
 *
 * @dev All match events are stored on-chain and emitted as logs.
 *      This makes FlashBet fully indexable by The Graph or any
 *      custom indexer — the frontend can reconstruct all state from logs.
 */

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

contract MatchRegistry is Ownable, Pausable {

    uint256 public constant MAX_EVENTS_PER_MATCH = 200;

    // ─────────────────────────────────────────────────────────────────────
    // TYPES
    // ─────────────────────────────────────────────────────────────────────

    enum MatchStatus { Scheduled, Live, HalfTime, Finished, Postponed, Cancelled }

    struct Match {
        uint256     id;
        string      homeTeam;
        string      awayTeam;
        string      competition;
        string      country;
        uint256     kickoffTime;
        uint8       homeScore;
        uint8       awayScore;
        uint8       elapsed;
        uint8       half;
        MatchStatus status;
        bool        exists;
    }

    struct MatchEvent {
        uint256 matchId;
        uint32  elapsed;
        string  eventType;    // GOAL, PENALTY, CORNER, FREEKICK, YELLOW_CARD, RED_CARD
        string  teamName;
        string  playerName;
        string  detail;
        uint256 timestamp;
        bool    isBetTrigger;
        uint256 betId;
    }

    // ─────────────────────────────────────────────────────────────────────
    // STATE
    // ─────────────────────────────────────────────────────────────────────

    address   public dataFeeder;
    uint256   public matchCount;

    mapping(uint256 => Match)         public matches;
    mapping(uint256 => MatchEvent[])  public matchEvents;
    uint256[]                         public liveMatchIds;
    mapping(uint256 => uint256)       private _liveIndex;

    // ─────────────────────────────────────────────────────────────────────
    // EVENTS
    // ─────────────────────────────────────────────────────────────────────

    event MatchRegistered(
        uint256 indexed matchId,
        string  homeTeam,
        string  awayTeam,
        string  competition,
        uint256 kickoffTime
    );
    event MatchStatusUpdated(uint256 indexed matchId, MatchStatus prev, MatchStatus next);
    event ScoreUpdated(uint256 indexed matchId, uint8 homeScore, uint8 awayScore, uint8 elapsed);
    event LiveEventRecorded(
        uint256 indexed matchId,
        uint256 eventIndex,
        string  eventType,
        string  teamName,
        uint32  elapsed,
        bool    isBetTrigger,
        uint256 betId
    );
    event DataFeederUpdated(address indexed prev, address indexed next);

    // ─────────────────────────────────────────────────────────────────────
    // MODIFIERS
    // ─────────────────────────────────────────────────────────────────────

    modifier onlyFeeder() {
        require(msg.sender == dataFeeder, "MatchRegistry: not feeder");
        _;
    }

    // ─────────────────────────────────────────────────────────────────────
    // CONSTRUCTOR
    // ─────────────────────────────────────────────────────────────────────

    constructor(address _owner, address _dataFeeder) Ownable(_owner) {
        require(_dataFeeder != address(0), "MatchRegistry: zero feeder");
        dataFeeder = _dataFeeder;
    }

    // ─────────────────────────────────────────────────────────────────────
    // FEEDER FUNCTIONS
    // ─────────────────────────────────────────────────────────────────────

    function registerMatch(
        string  calldata homeTeam,
        string  calldata awayTeam,
        string  calldata competition,
        string  calldata country,
        uint256          kickoffTime
    )
        external
        onlyFeeder
        whenNotPaused
        returns (uint256 matchId)
    {
        require(bytes(homeTeam).length    > 0, "MatchRegistry: empty homeTeam");
        require(bytes(awayTeam).length    > 0, "MatchRegistry: empty awayTeam");
        require(bytes(competition).length > 0, "MatchRegistry: empty competition");
        require(kickoffTime > block.timestamp, "MatchRegistry: kickoff in past");

        matchId = matchCount++;

        matches[matchId] = Match({
            id:          matchId,
            homeTeam:    homeTeam,
            awayTeam:    awayTeam,
            competition: competition,
            country:     country,
            kickoffTime: kickoffTime,
            homeScore:   0,
            awayScore:   0,
            elapsed:     0,
            half:        1,
            status:      MatchStatus.Scheduled,
            exists:      true
        });

        emit MatchRegistered(matchId, homeTeam, awayTeam, competition, kickoffTime);
    }

    function updateMatchStatus(uint256 matchId, MatchStatus newStatus) external onlyFeeder {
        Match storage m = matches[matchId];
        require(m.exists, "MatchRegistry: not found");

        MatchStatus prev = m.status;
        m.status = newStatus;

        if (newStatus == MatchStatus.Live && prev != MatchStatus.Live) {
            _addToLive(matchId);
        } else if (newStatus != MatchStatus.Live && prev == MatchStatus.Live) {
            _removeFromLive(matchId);
        }

        emit MatchStatusUpdated(matchId, prev, newStatus);
    }

    function updateScore(
        uint256 matchId,
        uint8   homeScore,
        uint8   awayScore,
        uint8   elapsed,
        uint8   half
    ) external onlyFeeder {
        Match storage m = matches[matchId];
        require(m.exists, "MatchRegistry: not found");
        m.homeScore = homeScore;
        m.awayScore = awayScore;
        m.elapsed   = elapsed;
        m.half      = half;
        emit ScoreUpdated(matchId, homeScore, awayScore, elapsed);
    }

    function recordEvent(
        uint256 matchId,
        uint32  elapsed,
        string  calldata eventType,
        string  calldata teamName,
        string  calldata playerName,
        string  calldata detail,
        bool    isBetTrigger,
        uint256 betId
    ) external onlyFeeder {
        Match storage m = matches[matchId];
        require(m.exists, "MatchRegistry: not found");
        require(matchEvents[matchId].length < MAX_EVENTS_PER_MATCH, "MatchRegistry: event limit");

        uint256 idx = matchEvents[matchId].length;
        matchEvents[matchId].push(MatchEvent({
            matchId:      matchId,
            elapsed:      elapsed,
            eventType:    eventType,
            teamName:     teamName,
            playerName:   playerName,
            detail:       detail,
            timestamp:    block.timestamp,
            isBetTrigger: isBetTrigger,
            betId:        betId
        }));

        emit LiveEventRecorded(matchId, idx, eventType, teamName, elapsed, isBetTrigger, betId);
    }

    // ─────────────────────────────────────────────────────────────────────
    // ADMIN
    // ─────────────────────────────────────────────────────────────────────

    function setDataFeeder(address _new) external onlyOwner {
        require(_new != address(0), "MatchRegistry: zero address");
        emit DataFeederUpdated(dataFeeder, _new);
        dataFeeder = _new;
    }

    function pause()   external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    // ─────────────────────────────────────────────────────────────────────
    // VIEW
    // ─────────────────────────────────────────────────────────────────────

    function getMatch(uint256 matchId)        external view returns (Match memory)       { return matches[matchId]; }
    function getMatchEvents(uint256 matchId)  external view returns (MatchEvent[] memory){ return matchEvents[matchId]; }
    function getLiveMatches()                 external view returns (uint256[] memory)   { return liveMatchIds; }
    function getEventCount(uint256 matchId)   external view returns (uint256)            { return matchEvents[matchId].length; }

    // ─────────────────────────────────────────────────────────────────────
    // INTERNAL
    // ─────────────────────────────────────────────────────────────────────

    function _addToLive(uint256 matchId) internal {
        if (_liveIndex[matchId] == 0) {
            liveMatchIds.push(matchId);
            _liveIndex[matchId] = liveMatchIds.length;
        }
    }

    function _removeFromLive(uint256 matchId) internal {
        uint256 idx = _liveIndex[matchId];
        if (idx == 0) return;
        uint256 lastId = liveMatchIds[liveMatchIds.length - 1];
        liveMatchIds[idx - 1] = lastId;
        _liveIndex[lastId]    = idx;
        liveMatchIds.pop();
        delete _liveIndex[matchId];
    }
}
