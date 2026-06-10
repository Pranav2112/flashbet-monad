import Image from "next/image";

export function FlashBetLogo({ height = 36 }: { height?: number }) {
  return (
    <Image
      src="/flashbet-logo.png"
      alt="FlashBet"
      width={Math.round(height * 4)}
      height={height}
      priority
      style={{
        height,
        width: "auto",
        objectFit: "contain",
      }}
    />
  );
}
