# Frogy Pixel pack size: 1 NFT

Decision by tuan, 23 Dec 2026: each pack holds 1 NFT, not 5.

## Current live staging state

- Sepolia contract `0x11fb19f6fA8602f9ADAffC3C6E50Bae626Aa6d0d` still has
  `PACK_SIZE = 5` and `claimPack(..., uint256[5] tokenIds, ...)`.
- That deployed bytecode cannot be changed by an admin call. A redeploy is
  required before single-NFT redeem/claim is enabled.
- Website and backend redeem are paused in the meantime so nobody burns FP
  for a 5-NFT voucher after the 1-NFT decision. Pack preview reveals 1 NFT.

## Redeploy checklist

1. `PACK_SIZE = 1`.
2. Voucher, `claimPack`, and `PackClaimed` carry one `uint256 tokenId`.
3. Guarantee `rarityOf(tokenId) >= tier` for that single token.
4. `totalMinted += 1`, balance `+1`, exactly one `Transfer`.
5. Backend signs a single-token voucher and excludes tokens already minted
   by the old staging contract.
6. Update ABI, frontend, and `NEXT_PUBLIC_TESTNET_CONTRACT`; disable the old
   claim path at switch-over.
7. Re-run contract tests and a Sepolia smoke claim proving exactly 1 mint.

## Price and odds notes, not final

Old numbers were designed for 5 NFTs per pack: final-price proposal
Common 2,000 / Rare 5,000 / Epic 12,000 / Legendary 30,000 FP, staging at
half. They must be recalculated for 1 NFT and are not published as final.

Warning: picking uniformly from every token at or above the pack tier
(Mythic excluded) would give upgrade odds far above the old 5-card proposal:

- Common: Common 60.79%, Rare 25.33%, Epic 10.13%, Legendary 3.75%
- Rare: Rare 64.60%, Epic 25.84%, Legendary 9.56%
- Epic: Epic 72.99%, Legendary 27.01%
- Legendary: Legendary 100%

Final odds, prices, stock, and claim fee need tuan approval, with Irfan's
recalculated proposal. Do not launch mainnet from these staging notes.
