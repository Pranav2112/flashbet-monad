#!/bin/bash
# FlashBet - Hardhat setup
# Run from the project root: bash setup.sh

set -e

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BOLD='\033[1m'
NC='\033[0m'

echo ""
echo -e "${BOLD}FlashBet Protocol - Hardhat 2.26 setup${NC}"
echo ""

echo -e "${BLUE}[1/4] Checking Node.js...${NC}"
if ! command -v node >/dev/null 2>&1; then
  echo -e "${RED}Node.js not found. Install Node.js 18+ from https://nodejs.org${NC}"
  exit 1
fi
echo -e "${GREEN}Node $(node --version)${NC}"

echo ""
echo -e "${BLUE}[2/4] Installing contract dependencies...${NC}"
cd contracts
npm install
echo -e "${GREEN}Contract dependencies installed${NC}"

echo ""
echo -e "${BLUE}[3/4] Compiling and testing contracts...${NC}"
npm run check
echo -e "${GREEN}Hardhat compile and tests passed${NC}"

echo ""
echo -e "${BLUE}[4/5] Installing backend dependencies...${NC}"
cd ../backend
npm install
echo -e "${GREEN}Backend dependencies installed${NC}"

echo ""
echo -e "${BLUE}[5/5] Installing frontend dependencies...${NC}"
cd ../frontend
npm install
npm run build
echo -e "${GREEN}Frontend dependencies installed and build passed${NC}"

echo ""
echo -e "${BOLD}Setup complete${NC}"
echo ""
echo -e "${YELLOW}Next steps:${NC}"
echo "1. Create env files:"
echo "   cp contracts/.env.example contracts/.env"
echo "   cp backend/.env.example backend/.env"
echo ""
echo "2. Fill PRIVATE_KEY in both env files. Use a burner wallet."
echo ""
echo "3. Deploy contracts:"
echo "   cd contracts"
echo "   npm run deploy"
echo ""
echo "4. Copy deployed addresses into backend/.env."
echo ""
echo "5. Start backend:"
echo "   cd ../backend"
echo "   npm start"
echo ""
echo "6. Start frontend in a second terminal:"
echo "   cd frontend"
echo "   npm run dev"
