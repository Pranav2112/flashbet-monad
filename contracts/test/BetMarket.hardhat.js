const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("BetMarket", function () {
  const FEE_BPS = 200;
  const MATCH_ID = 42;
  const DURATION = 60;

  let owner;
  let oracle;
  let alice;
  let bob;
  let carol;
  let market;

  async function deployMarket() {
    [owner, oracle, alice, bob, carol] = await ethers.getSigners();
    const BetMarket = await ethers.getContractFactory("BetMarket");
    market = await BetMarket.deploy(owner.address, oracle.address, FEE_BPS);
    await market.waitForDeployment();
  }

  async function createMarket() {
    const tx = await market.connect(oracle).createMarket(
      "Will Brazil score this penalty?",
      "PENALTY",
      "Brazil",
      MATCH_ID,
      23,
      DURATION
    );
    await tx.wait();
    return 0;
  }

  async function createResolved(outcome) {
    const betId = await createMarket();
    await market.connect(alice).placeBet(betId, true, { value: ethers.parseEther("1") });
    await market.connect(bob).placeBet(betId, false, { value: ethers.parseEther("1") });
    await time.increase(DURATION + 1);
    await market.connect(oracle).resolveMarket(betId, outcome);
    return betId;
  }

  beforeEach(deployMarket);

  it("deploys with owner, oracle, and fee", async function () {
    expect(await market.owner()).to.equal(owner.address);
    expect(await market.oracleManager()).to.equal(oracle.address);
    expect(await market.feeBps()).to.equal(FEE_BPS);
    expect(await market.betCount()).to.equal(0);
  });

  it("creates a market from the oracle", async function () {
    await expect(
      market.connect(oracle).createMarket("Will Brazil score?", "PENALTY", "Brazil", MATCH_ID, 23, DURATION)
    ).to.emit(market, "MarketCreated");

    const m = await market.getMarket(0);
    expect(m.matchId).to.equal(MATCH_ID);
    expect(m.elapsed).to.equal(23);
    expect(m.status).to.equal(0);
  });

  it("blocks non-oracle market creation", async function () {
    await expect(
      market.connect(alice).createMarket("Q", "CORNER", "Brazil", 1, 1, DURATION)
    ).to.be.revertedWith("BetMarket: not oracle");
  });

  it("accepts YES bets", async function () {
    const betId = await createMarket();
    await expect(market.connect(alice).placeBet(betId, true, { value: ethers.parseEther("1") }))
      .to.emit(market, "BetPlaced")
      .withArgs(betId, alice.address, true, ethers.parseEther("1"), ethers.parseEther("1"), 0);

    const m = await market.getMarket(betId);
    expect(m.totalYes).to.equal(ethers.parseEther("1"));
    expect(m.totalNo).to.equal(0);
  });

  it("accepts NO bets", async function () {
    const betId = await createMarket();
    await market.connect(bob).placeBet(betId, false, { value: ethers.parseEther("1") });

    const m = await market.getMarket(betId);
    expect(m.totalYes).to.equal(0);
    expect(m.totalNo).to.equal(ethers.parseEther("1"));
  });

  it("rejects bets after the betting window closes", async function () {
    const betId = await createMarket();
    await time.increase(DURATION + 1);

    await expect(
      market.connect(alice).placeBet(betId, true, { value: ethers.parseEther("1") })
    ).to.be.revertedWith("BetMarket: window closed");
  });

  it("resolves a market from the oracle", async function () {
    const betId = await createMarket();
    await time.increase(DURATION + 1);

    await expect(market.connect(oracle).resolveMarket(betId, true))
      .to.emit(market, "MarketResolved");

    const m = await market.getMarket(betId);
    expect(m.status).to.equal(2);
    expect(m.outcome).to.equal(true);
  });

  it("blocks unauthorized resolution", async function () {
    const betId = await createMarket();
    await expect(market.connect(alice).resolveMarket(betId, true))
      .to.be.revertedWith("BetMarket: not oracle");
  });

  it("pays the winning YES side", async function () {
    const betId = await createResolved(true);

    await expect(() => market.connect(alice).claimWinnings(betId))
      .to.changeEtherBalance(alice, ethers.parseEther("1.96"));
  });

  it("pays the winning NO side", async function () {
    const betId = await createResolved(false);

    await expect(() => market.connect(bob).claimWinnings(betId))
      .to.changeEtherBalance(bob, ethers.parseEther("1.96"));
  });

  it("blocks losers from claiming", async function () {
    const betId = await createResolved(true);

    await expect(market.connect(bob).claimWinnings(betId))
      .to.be.revertedWith("BetMarket: no winning stake");
  });

  it("prevents double claims", async function () {
    const betId = await createResolved(true);
    await market.connect(alice).claimWinnings(betId);

    await expect(market.connect(alice).claimWinnings(betId))
      .to.be.revertedWith("BetMarket: already claimed");
  });

  it("refunds cancelled markets", async function () {
    const betId = await createMarket();
    await market.connect(alice).placeBet(betId, true, { value: ethers.parseEther("1") });
    await market.connect(bob).placeBet(betId, false, { value: ethers.parseEther("2") });

    await time.increase(DURATION + Number(await market.RESOLUTION_GRACE()) + 1);
    await market.connect(carol).triggerCancel(betId);

    await expect(() => market.connect(alice).refundStake(betId))
      .to.changeEtherBalance(alice, ethers.parseEther("1"));
    await expect(() => market.connect(bob).refundStake(betId))
      .to.changeEtherBalance(bob, ethers.parseEther("2"));
  });

  it("quotes live parimutuel odds", async function () {
    const betId = await createMarket();
    await market.connect(bob).placeBet(betId, false, { value: ethers.parseEther("1") });

    const [payout, odds] = await market.quotePayout(betId, true, ethers.parseEther("1"));
    expect(payout).to.equal(ethers.parseEther("1.96"));
    expect(odds).to.equal(196);
  });
});
