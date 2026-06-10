"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAccount } from "wagmi";
import { WalletButton } from "@/components/WalletButton";
import { FlashBetLogo } from "@/components/FlashBetLogo";
import { BetModal } from "@/components/BetModal";
import { ClaimButton } from "@/components/ClaimButton";
import { useFlashBetFeed, type MarketState } from "@/components/useFlashBetFeed";
import { getMyBets, saveMyBet, type MyBet } from "@/components/BetModal";

const ACCENT = "#ff8c32";
const GREEN  = "#34d27b";
const RED    = "#ff5a5a";
const FEE_BPS = 200;

function fmt(n: number) {
  if (n === 0) return "0";
  return n.toFixed(3).replace(/\.?0+$/, "");
}

function computePayout(yesPool: number, noPool: number, side: "YES"|"NO", stake: number) {
  const myPool = side === "YES" ? yesPool + stake : noPool + stake;
  const other  = side === "YES" ? noPool : yesPool;
  const total  = myPool + other;
  const net    = total - (total * FEE_BPS / 10000);
  return myPool > 0 ? (stake / myPool) * net : 0;
}

function useCountdown(closesAt: number) {
  const [secs, setSecs] = useState(() => Math.max(0, Math.floor((closesAt - Date.now()) / 1000)));
  useEffect(() => {
    if (closesAt <= Date.now()) return;
    const id = setInterval(() => {
      const s = Math.max(0, Math.floor((closesAt - Date.now()) / 1000));
      setSecs(s);
    }, 1000);
    return () => clearInterval(id);
  }, [closesAt]);
  if (secs <= 0) return "Closed";
  if (secs < 60) return `${secs}s left`;
  return `${Math.floor(secs / 60)}m ${secs % 60}s left`;
}

// ── Market card ───────────────────────────────────────────────────────────────

function MarketCard({ market, myBet, onBet, onClaimed }: {
  market: MarketState;
  myBet: MyBet | undefined;
  onBet: (m: MarketState) => void;
  onClaimed: (betId: number) => void;
}) {
  const total  = market.yesAmount + market.noAmount;
  const yesPct = total > 0 ? Math.round((market.yesAmount / total) * 100) : 50;
  const noPct  = 100 - yesPct;
  const countdown = useCountdown(market.closesAt);
  const isOpen     = market.status === "open" && market.closesAt > Date.now();
  const isResolved = market.status === "resolved";

  const userWon  = myBet && isResolved && myBet.side === market.winningSide && !myBet.claimed;
  const userLost = myBet && isResolved && myBet.side !== market.winningSide;

  const estPayout = myBet && userWon
    ? computePayout(market.yesAmount, market.noAmount, myBet.side, parseFloat(myBet.amount)).toFixed(4)
    : undefined;

  return (
    <article style={{
      flexShrink: 0, width: 300,
      display: "flex", flexDirection: "column", gap: 12,
      padding: 18, borderRadius: 16,
      border: isOpen
        ? "1px solid rgba(255,140,50,0.45)"
        : isResolved
          ? (userWon ? "1px solid rgba(52,210,123,0.5)" : "1px solid rgba(255,255,255,0.08)")
          : "1px solid rgba(255,255,255,0.06)",
      background: isOpen
        ? "linear-gradient(180deg,rgba(255,107,24,0.1),rgba(0,0,0,0.7))"
        : isResolved && userWon
          ? "linear-gradient(180deg,rgba(52,210,123,0.1),rgba(0,0,0,0.7))"
          : "linear-gradient(180deg,rgba(28,28,32,0.9),rgba(0,0,0,0.8))",
    }}>
      {/* header */}
      <div style={{ display:"flex", alignItems:"center", gap:8 }}>
        <span style={{ fontSize:10, fontWeight:800, letterSpacing:"0.08em", color: isOpen ? ACCENT : isResolved ? GREEN : "rgba(255,255,255,0.4)" }}>
          MARKET #{market.betId}
        </span>
        <span style={{
          marginLeft:"auto", padding:"3px 9px", borderRadius:999, fontSize:10, fontWeight:700,
          color: isOpen ? ACCENT : isResolved ? GREEN : "rgba(255,255,255,0.4)",
          background: isOpen ? "rgba(255,140,50,0.13)" : isResolved ? "rgba(52,210,123,0.12)" : "rgba(255,255,255,0.05)",
        }}>
          {isOpen ? countdown : isResolved ? `${market.winningSide} won` : "Closed"}
        </span>
      </div>

      {/* question */}
      <p style={{ margin:0, fontSize:14, fontWeight:700, lineHeight:1.4, color:"#ededed" }}>
        {market.question}
      </p>
      <p style={{ margin:0, fontSize:11, color:"rgba(255,255,255,0.4)" }}>
        {market.elapsed}′ · {market.eventType} · {market.team}
      </p>

      {/* pools */}
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
        {(["YES","NO"] as const).map(side => {
          const amt   = side==="YES" ? market.yesAmount : market.noAmount;
          const pct   = side==="YES" ? yesPct : noPct;
          const color = side==="YES" ? GREEN : RED;
          const winner = isResolved && market.winningSide === side;
          return (
            <div key={side} style={{
              padding:10, borderRadius:10,
              background: winner ? "rgba(52,210,123,0.12)" : `rgba(${side==="YES"?"52,210,123":"255,90,90"},0.06)`,
              border: winner ? "1px solid rgba(52,210,123,0.3)" : "none",
            }}>
              <div style={{ fontSize:10, color:"rgba(255,255,255,0.4)", marginBottom:2 }}>{side} {winner?"✓":""}</div>
              <div style={{ fontSize:15, fontWeight:800, color }}>{fmt(amt)} MON</div>
              <div style={{ marginTop:5, height:3, borderRadius:3, background:"rgba(255,255,255,0.07)" }}>
                <div style={{ width:`${pct}%`, height:"100%", borderRadius:3, background:color }} />
              </div>
              <div style={{ marginTop:3, fontSize:10, color:"rgba(255,255,255,0.3)" }}>{pct}%</div>
            </div>
          );
        })}
      </div>

      {/* user position badge */}
      {myBet && (
        <div style={{
          padding:"8px 12px", borderRadius:9, fontSize:12,
          background: userWon?"rgba(52,210,123,0.1)":userLost?"rgba(255,90,90,0.07)":"rgba(255,255,255,0.04)",
          border:`1px solid ${userWon?"rgba(52,210,123,0.3)":userLost?"rgba(255,90,90,0.2)":"rgba(255,255,255,0.07)"}`,
        }}>
          <span style={{ color:"rgba(255,255,255,0.5)" }}>Your bet: </span>
          <span style={{ color:myBet.side==="YES"?GREEN:RED, fontWeight:700 }}>{myBet.side}</span>
          <span style={{ color:"rgba(255,255,255,0.5)" }}> · {myBet.amount} MON</span>
          {userLost && <span style={{ color:RED, fontWeight:700 }}> · Lost</span>}
          {myBet.claimed && <span style={{ color:GREEN, fontWeight:700 }}> · Claimed ✓</span>}
        </div>
      )}

      {/* actions */}
      <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
        {isOpen && (
          <button onClick={() => onBet(market)} style={{
            flex:1, padding:"10px", borderRadius:10,
            background:ACCENT, color:"#000", fontWeight:800, fontSize:14, border:"none", cursor:"pointer",
          }}>
            Place Bet
          </button>
        )}
        {userWon && (
          <ClaimButton
            betId={market.betId}
            expectedPayout={estPayout}
            onClaimed={() => onClaimed(market.betId)}
          />
        )}
        {market.explorerUrl && (
          <a href={market.explorerUrl} target="_blank" rel="noreferrer" style={{
            padding:"8px 12px", borderRadius:9,
            background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)",
            color:"rgba(255,179,128,0.8)", fontSize:12, textDecoration:"none",
          }}>Tx ↗</a>
        )}
      </div>
    </article>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function FootballPage() {
  const { status, match, markets, events } = useFlashBetFeed();
  const { isConnected } = useAccount();

  const [betTarget,   setBetTarget]   = useState<MarketState | null>(null);
  const [myBets,      setMyBets]      = useState<MyBet[]>([]);
  const [showFulltime, setShowFulltime] = useState(false);

  // Refresh myBets from localStorage
  const refreshBets = useCallback(() => setMyBets(getMyBets()), []);
  useEffect(() => { refreshBets(); }, [refreshBets]);

  // When market resolves, update localStorage for any bet the user placed on it
  useEffect(() => {
    markets.forEach(m => {
      if (m.status !== "resolved" || !m.winningSide) return;
      const bets = getMyBets();
      let changed = false;
      bets.forEach(b => {
        if (b.betId === m.betId && b.won === undefined) {
          b.won        = b.side === m.winningSide;
          b.winningSide = m.winningSide;
          b.resolvedAt = Date.now();
          changed = true;
        }
      });
      if (changed) {
        localStorage.setItem("flashbet_bets", JSON.stringify(bets));
        setMyBets([...bets]);
      }
    });
  }, [markets]);

  // Show fulltime banner
  useEffect(() => {
    if (match.status === "Fulltime") {
      setShowFulltime(true);
      const t = setTimeout(() => setShowFulltime(false), 8000);
      return () => clearTimeout(t);
    }
  }, [match.status]);

  function handleClaimed(betId: number) {
    const bets = getMyBets().map(b => b.betId === betId ? { ...b, claimed: true } : b);
    localStorage.setItem("flashbet_bets", JSON.stringify(bets));
    setMyBets(bets);
  }

  const isLive    = match.status === "Live" || match.status === "Halftime";
  const openCount = markets.filter(m => m.status === "open" && m.closesAt > Date.now()).length;
  const statusColor = status === "open" ? GREEN : status === "connecting" ? ACCENT : RED;

  // Bets that are won and not yet claimed — always show claim even if market card is gone
  const claimableBets = myBets.filter(b => b.won === true && !b.claimed);

  // Split markets: open first, then resolved
  const openMarkets     = markets.filter(m => m.status === "open");
  const resolvedMarkets = markets.filter(m => m.status === "resolved");

  return (
    <div style={{ minHeight:"100dvh", background:"#000", color:"#fff" }}>
      <style>{`
        @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.3}}
        @keyframes slideDown{from{transform:translateY(-60px);opacity:0}to{transform:translateY(0);opacity:1}}
        ::-webkit-scrollbar{width:4px;height:4px}
        ::-webkit-scrollbar-thumb{background:rgba(255,255,255,0.15);border-radius:4px}
      `}</style>

      {/* FULLTIME BANNER */}
      {showFulltime && (
        <div style={{
          position:"fixed", top:0, left:0, right:0, zIndex:200,
          padding:"18px 24px",
          background:"linear-gradient(135deg,#1a1a00,#2a1a00)",
          border:"2px solid "+ACCENT,
          display:"flex", alignItems:"center", justifyContent:"center", gap:20,
          animation:"slideDown 0.4s ease",
          boxShadow:"0 4px 40px rgba(255,140,50,0.4)",
        }}>
          <span style={{ fontSize:28 }}>🏁</span>
          <div style={{ textAlign:"center" }}>
            <div style={{ fontSize:20, fontWeight:900, color:ACCENT }}>FULL TIME</div>
            <div style={{ fontSize:26, fontWeight:900, color:"#fff", marginTop:4 }}>
              {match.homeTeam} {match.homeScore} – {match.awayScore} {match.awayTeam}
            </div>
          </div>
          <span style={{ fontSize:28 }}>🏁</span>
        </div>
      )}

      {/* NAV */}
      <nav style={{
        display:"flex", alignItems:"center", justifyContent:"space-between",
        padding:"0 24px", height:64,
        borderBottom:"1px solid rgba(255,255,255,0.06)",
        background:"rgba(0,0,0,0.95)", backdropFilter:"blur(16px)",
        position:"sticky", top:0, zIndex:40,
      }}>
        <div style={{ display:"flex", alignItems:"center", gap:16 }}>
          <Link href="/" style={{ color:"rgba(255,255,255,0.5)", textDecoration:"none", fontSize:20 }}>←</Link>
          <FlashBetLogo height={34} />
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:12 }}>
          <div style={{ display:"flex", alignItems:"center", gap:6, fontSize:12, color:statusColor }}>
            <span style={{ width:7, height:7, borderRadius:"50%", background:statusColor, display:"inline-block",
              animation: status==="open" ? "pulse 2s infinite" : "none" }} />
            {status === "open" ? "Connected" : status.toUpperCase()}
          </div>
          <WalletButton />
        </div>
      </nav>

      <div style={{ maxWidth:1200, margin:"0 auto", padding:"24px 20px", display:"flex", flexDirection:"column", gap:24 }}>

        {/* SCOREBOARD */}
        <div style={{
          padding:"28px 32px", borderRadius:20,
          border:"1px solid rgba(255,255,255,0.07)",
          background:"linear-gradient(145deg,rgba(28,28,32,0.9),rgba(10,10,12,0.95))",
        }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:20 }}>
            <span style={{ fontSize:12, color:"rgba(255,255,255,0.4)", fontWeight:600 }}>⚽ {match.competition}</span>
            {isLive && (
              <span style={{ display:"flex", alignItems:"center", gap:5, padding:"3px 10px", borderRadius:999,
                background:"rgba(255,90,90,0.15)", border:"1px solid rgba(255,90,90,0.35)" }}>
                <span style={{ width:6, height:6, borderRadius:"50%", background:"#ff5a5a", animation:"pulse 1.2s infinite" }} />
                <span style={{ fontSize:10, fontWeight:800, color:"#ff5a5a" }}>LIVE {match.elapsed}′</span>
              </span>
            )}
            {match.status === "Fulltime" && (
              <span style={{ padding:"3px 10px", borderRadius:999, background:"rgba(255,140,50,0.15)",
                border:"1px solid rgba(255,140,50,0.3)", fontSize:10, fontWeight:800, color:ACCENT }}>
                FULL TIME
              </span>
            )}
            {match.status === "Halftime" && (
              <span style={{ padding:"3px 10px", borderRadius:999, background:"rgba(255,255,255,0.07)",
                fontSize:10, fontWeight:800, color:"rgba(255,255,255,0.6)" }}>
                HALF TIME
              </span>
            )}
            {openCount > 0 && (
              <span style={{ marginLeft:"auto", padding:"3px 10px", borderRadius:999,
                background:"rgba(255,140,50,0.12)", border:"1px solid rgba(255,140,50,0.25)",
                fontSize:11, color:ACCENT, fontWeight:700 }}>
                {openCount} market{openCount!==1?"s":""} open
              </span>
            )}
          </div>

          <div style={{ display:"grid", gridTemplateColumns:"1fr auto 1fr", alignItems:"center", gap:20 }}>
            <div>
              <div style={{ fontSize:36 }}>🇧🇷</div>
              <div style={{ fontSize:24, fontWeight:900, color:"#fff", marginTop:8 }}>{match.homeTeam}</div>
            </div>
            <div style={{ textAlign:"center", padding:"16px 32px", borderRadius:16,
              background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)", minWidth:150 }}>
              <div style={{ fontSize:48, fontWeight:900, color:ACCENT, lineHeight:1 }}>
                {match.homeScore} – {match.awayScore}
              </div>
              {isLive && (
                <div style={{ fontSize:13, color:"rgba(255,255,255,0.4)", marginTop:8, fontWeight:600 }}>
                  {match.half===2?"2nd":"1st"} Half · {match.elapsed}′
                </div>
              )}
              {match.status==="Fulltime" && (
                <div style={{ fontSize:13, color:ACCENT, marginTop:8, fontWeight:700 }}>Final Score</div>
              )}
            </div>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:36 }}>🇦🇷</div>
              <div style={{ fontSize:24, fontWeight:900, color:"#fff", marginTop:8 }}>{match.awayTeam}</div>
            </div>
          </div>
        </div>

        {/* CLAIMABLE WINNINGS — always visible even if market cards gone */}
        {claimableBets.length > 0 && (
          <div style={{
            padding:"20px 24px", borderRadius:16,
            border:"2px solid rgba(52,210,123,0.5)",
            background:"linear-gradient(135deg,rgba(52,210,123,0.1),rgba(0,0,0,0.7))",
          }}>
            <div style={{ fontSize:16, fontWeight:900, color:GREEN, marginBottom:16 }}>
              🏆 You have winning bets to claim!
            </div>
            <div style={{ display:"flex", gap:12, flexWrap:"wrap" }}>
              {claimableBets.map(bet => {
                const market = markets.find(m => m.betId === bet.betId);
                const estPayout = market
                  ? computePayout(market.yesAmount, market.noAmount, bet.side, parseFloat(bet.amount)).toFixed(4)
                  : undefined;
                return (
                  <div key={bet.betId} style={{
                    padding:"14px 18px", borderRadius:12,
                    background:"rgba(52,210,123,0.08)", border:"1px solid rgba(52,210,123,0.3)",
                    display:"flex", flexDirection:"column", gap:8,
                  }}>
                    <div style={{ fontSize:13, color:"rgba(255,255,255,0.7)" }}>
                      Market #{bet.betId} · <span style={{ color:GREEN, fontWeight:700 }}>{bet.side}</span> · {bet.amount} MON
                    </div>
                    {estPayout && (
                      <div style={{ fontSize:12, color:"rgba(255,255,255,0.5)" }}>
                        Est. receive: <span style={{ color:GREEN, fontWeight:700 }}>{estPayout} MON</span>
                      </div>
                    )}
                    <ClaimButton
                      betId={bet.betId}
                      expectedPayout={estPayout}
                      onClaimed={() => handleClaimed(bet.betId)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* MY BETS HISTORY */}
        {myBets.length > 0 && (
          <div style={{
            padding:"16px 20px", borderRadius:14,
            border:"1px solid rgba(255,140,50,0.2)", background:"rgba(255,140,50,0.04)",
          }}>
            <div style={{ fontSize:12, fontWeight:700, color:ACCENT, marginBottom:10, letterSpacing:"0.06em" }}>
              MY BETS ({myBets.length})
            </div>
            <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
              {myBets.map(bet => {
                const isWon  = bet.won === true;
                const isLost = bet.won === false;
                return (
                  <div key={`${bet.betId}-${bet.txHash}`} style={{
                    padding:"8px 14px", borderRadius:9, fontSize:12,
                    background: isWon && !bet.claimed ? "rgba(52,210,123,0.1)" : isLost ? "rgba(255,90,90,0.07)" : "rgba(255,255,255,0.04)",
                    border:`1px solid ${isWon && !bet.claimed ? "rgba(52,210,123,0.3)" : isLost ? "rgba(255,90,90,0.2)" : "rgba(255,255,255,0.07)"}`,
                  }}>
                    <span style={{ color:"rgba(255,255,255,0.5)" }}>#{bet.betId} · </span>
                    <span style={{ color:bet.side==="YES"?GREEN:RED, fontWeight:700 }}>{bet.side}</span>
                    <span style={{ color:"rgba(255,255,255,0.5)" }}> · {bet.amount} MON · </span>
                    <span style={{ fontWeight:700, color: bet.claimed ? GREEN : isWon ? GREEN : isLost ? RED : "rgba(255,255,255,0.4)" }}>
                      {bet.claimed ? "Claimed ✓" : isWon ? "Won 🏆" : isLost ? "Lost" : "Pending"}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CONNECT WALLET CTA */}
        {!isConnected && (
          <div style={{
            padding:"18px 24px", borderRadius:14,
            border:"1px solid rgba(255,140,50,0.25)", background:"rgba(255,140,50,0.06)",
            display:"flex", alignItems:"center", justifyContent:"space-between", gap:16, flexWrap:"wrap",
          }}>
            <div>
              <div style={{ fontSize:14, fontWeight:700, color:"#fff" }}>Connect your wallet to bet</div>
              <div style={{ fontSize:12, color:"rgba(255,255,255,0.4)", marginTop:4 }}>
                Use a wallet that is NOT the oracle wallet (0x01CB1...94575)
              </div>
            </div>
            <WalletButton />
          </div>
        )}

        {/* OPEN MARKETS */}
        <div>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16 }}>
            <h2 style={{ margin:0, fontSize:18, fontWeight:800, color:"#fff" }}>Open Markets</h2>
            <span style={{ fontSize:13, color:ACCENT, fontWeight:700 }}>{openMarkets.length} open</span>
          </div>
          {openMarkets.length === 0 ? (
            <div style={{
              padding:40, borderRadius:16, border:"1px dashed rgba(255,255,255,0.1)",
              textAlign:"center", color:"rgba(255,255,255,0.35)", fontSize:14,
            }}>
              {status==="open" ? "Waiting for next match event..." : "Start the backend to begin."}
            </div>
          ) : (
            <div style={{ display:"flex", gap:14, overflowX:"auto", paddingBottom:8 }}>
              {openMarkets.map(m => (
                <MarketCard key={m.betId} market={m}
                  myBet={myBets.find(b => b.betId === m.betId)}
                  onBet={setBetTarget}
                  onClaimed={handleClaimed} />
              ))}
            </div>
          )}
        </div>

        {/* RESOLVED MARKETS */}
        {resolvedMarkets.length > 0 && (
          <div>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16 }}>
              <h2 style={{ margin:0, fontSize:18, fontWeight:800, color:"#fff" }}>Resolved Markets</h2>
              <span style={{ fontSize:13, color:"rgba(255,255,255,0.4)", fontWeight:700 }}>{resolvedMarkets.length} settled</span>
            </div>
            <div style={{ display:"flex", gap:14, overflowX:"auto", paddingBottom:8 }}>
              {resolvedMarkets.map(m => (
                <MarketCard key={m.betId} market={m}
                  myBet={myBets.find(b => b.betId === m.betId)}
                  onBet={setBetTarget}
                  onClaimed={handleClaimed} />
              ))}
            </div>
          </div>
        )}

        {/* LIVE FEED */}
        <div>
          <h2 style={{ margin:"0 0 16px", fontSize:18, fontWeight:800, color:"#fff" }}>Live Feed</h2>
          <div style={{ display:"flex", flexDirection:"column", gap:8, maxHeight:320, overflowY:"auto" }}>
            {events.length === 0 ? (
              <div style={{ color:"rgba(255,255,255,0.3)", fontSize:13, padding:16 }}>Waiting for events...</div>
            ) : events.map(event => (
              <a key={event.id} href={event.explorerUrl||undefined} target={event.explorerUrl?"_blank":undefined}
                rel="noreferrer" style={{
                  display:"block", padding:"10px 14px", borderRadius:10,
                  border:"1px solid rgba(255,255,255,0.05)", background:"rgba(255,255,255,0.02)", textDecoration:"none",
                }}>
                <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                  <span style={{ fontSize:10, color:ACCENT, fontWeight:800 }}>{event.type}</span>
                  <span style={{ marginLeft:"auto", fontSize:10, color:"rgba(255,255,255,0.3)" }}>{event.time}</span>
                  {event.explorerUrl && <span style={{ fontSize:10, color:"rgba(255,179,128,0.6)" }}>↗</span>}
                </div>
                <div style={{ marginTop:4, fontSize:12, lineHeight:1.4, color:"rgba(255,255,255,0.7)" }}>{event.label}</div>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* BET MODAL */}
      {betTarget && (
        <BetModal market={betTarget} onClose={() => { setBetTarget(null); refreshBets(); }} />
      )}
    </div>
  );
}
