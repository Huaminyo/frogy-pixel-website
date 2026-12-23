// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

/// Frogy Pixel pack contract — SEPOLIA TESTNET STAGING ONLY.
/// Not audited, not for mainnet. Mainnet needs VRF/commit-reveal + audit.
/// Flow: backend signs a voucher (wallet, tier, fpCost, nonce, expiry, 5 tokenIds)
/// after burning test FP off-chain. User pays claim fee and mints the 5 tokens.
/// Tier guarantee: tokenIds[0] rarity >= tier, verified on-chain via rarity bitmaps
/// built from the official 10,000-token index. Rarity: 0 Common 1 Rare 2 Epic
/// 3 Legendary 4 Mythic. Pack tiers: 0..3 (Mythic never sold as a pack tier).
contract FrogyPackTestnet {
    string public constant name = "Frogy Pixel Testnet";
    string public constant symbol = "FROGY-T";
    uint256 public constant MAX_SUPPLY = 10000;
    uint256 public constant PACK_SIZE = 5;
    uint256 public claimFee = 0.001 ether; // Sepolia test ETH, staging only

    address public owner;
    address public signer; // backend voucher signer
    string public baseURI;
    bool public paused;
    uint256 public totalMinted;
    uint256 private _lock = 1;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) public getApproved;
    mapping(address => mapping(address => bool)) public isApprovedForAll;
    mapping(bytes32 => bool) public usedNonce; // keccak(wallet, nonce)
    // rarity bitmaps: bit (id-1) in word (id-1)/256. Common = none of the four.
    uint256[40] private _rareBits;
    uint256[40] private _epicBits;
    uint256[40] private _legendaryBits;
    uint256[40] private _mythicBits;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner_, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner_, address indexed operator, bool approved);
    event PackClaimed(address indexed wallet, uint8 tier, uint256 fpCost, uint256 nonce, uint256[5] tokenIds);
    event SignerUpdated(address signer);
    event ClaimFeeUpdated(uint256 fee);
    event Paused(bool paused);

    error NotOwner(); error Paused_(); error BadFee(); error BadTier();
    error Expired(); error NonceUsed(); error BadSignature();
    error BadToken(); error AlreadyMinted(); error TierGuarantee();
    error Reentrant(); error NotTokenOwner(); error ZeroAddress();

    constructor(address signer_, string memory baseURI_,
        uint256[40] memory rareBits, uint256[40] memory epicBits,
        uint256[40] memory legendaryBits, uint256[40] memory mythicBits) {
        if (signer_ == address(0)) revert ZeroAddress();
        owner = msg.sender; signer = signer_; baseURI = baseURI_;
        _rareBits = rareBits; _epicBits = epicBits;
        _legendaryBits = legendaryBits; _mythicBits = mythicBits;
    }

    modifier onlyOwner() { if (msg.sender != owner) revert NotOwner(); _; }
    modifier nonReentrant() {
        if (_lock != 1) revert Reentrant();
        _lock = 2; _; _lock = 1;
    }

    function rarityOf(uint256 tokenId) public view returns (uint8) {
        if (tokenId == 0 || tokenId > MAX_SUPPLY) revert BadToken();
        uint256 w = (tokenId - 1) / 256;
        uint256 bit = 1 << ((tokenId - 1) % 256);
        if (_mythicBits[w] & bit != 0) return 4;
        if (_legendaryBits[w] & bit != 0) return 3;
        if (_epicBits[w] & bit != 0) return 2;
        if (_rareBits[w] & bit != 0) return 1;
        return 0;
    }

    function voucherHash(address wallet, uint8 tier, uint256 fpCost, uint256 nonce,
        uint256 expiry, uint256[5] calldata tokenIds) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), block.chainid, wallet, tier, fpCost, nonce, expiry, tokenIds));
    }

    function claimPack(uint8 tier, uint256 fpCost, uint256 nonce, uint256 expiry,
        uint256[5] calldata tokenIds, bytes calldata signature)
        external payable nonReentrant {
        if (paused) revert Paused_();
        if (tier > 3) revert BadTier();
        if (msg.value != claimFee) revert BadFee();
        if (block.timestamp > expiry) revert Expired();
        bytes32 nonceKey = keccak256(abi.encode(msg.sender, nonce));
        if (usedNonce[nonceKey]) revert NonceUsed();
        bytes32 digest = keccak256(abi.encodePacked(
            "\x19Ethereum Signed Message:\n32",
            voucherHash(msg.sender, tier, fpCost, nonce, expiry, tokenIds)));
        if (_recover(digest, signature) != signer) revert BadSignature();
        // tier guarantee: guaranteed slot meets minimum rarity, checked on-chain
        if (rarityOf(tokenIds[0]) < tier) revert TierGuarantee();
        for (uint256 i = 0; i < PACK_SIZE; i++) {
            uint256 id = tokenIds[i];
            if (id == 0 || id > MAX_SUPPLY) revert BadToken();
            if (_owners[id] != address(0)) revert AlreadyMinted();
            for (uint256 j = 0; j < i; j++) if (tokenIds[j] == id) revert AlreadyMinted();
        }
        // effects before interactions (mint callback last via _mint loop order)
        usedNonce[nonceKey] = true;
        totalMinted += PACK_SIZE;
        for (uint256 i = 0; i < PACK_SIZE; i++) {
            _owners[tokenIds[i]] = msg.sender;
            _balances[msg.sender]++;
            emit Transfer(address(0), msg.sender, tokenIds[i]);
        }
        emit PackClaimed(msg.sender, tier, fpCost, nonce, tokenIds);
    }

    function _recover(bytes32 digest, bytes calldata sig) internal pure returns (address) {
        if (sig.length != 65) revert BadSignature();
        bytes32 r; bytes32 s; uint8 v;
        assembly { r := calldataload(sig.offset) s := calldataload(add(sig.offset, 32)) v := byte(0, calldataload(add(sig.offset, 64))) }
        if (v < 27) v += 27;
        address a = ecrecover(digest, v, r, s);
        if (a == address(0)) revert BadSignature();
        return a;
    }

    // ---- ERC721 minimal ----
    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == 0x80ac58cd || id == 0x5b5e139f || id == 0x01ffc9a7;
    }
    function balanceOf(address a) external view returns (uint256) {
        if (a == address(0)) revert ZeroAddress();
        return _balances[a];
    }
    function ownerOf(uint256 id) public view returns (address) {
        address o = _owners[id];
        if (o == address(0)) revert BadToken();
        return o;
    }
    function tokenURI(uint256 id) external view returns (string memory) {
        ownerOf(id);
        return string(abi.encodePacked(baseURI, _toString(id), ".json"));
    }
    function approve(address to, uint256 id) external {
        address o = ownerOf(id);
        if (msg.sender != o && !isApprovedForAll[o][msg.sender]) revert NotTokenOwner();
        getApproved[id] = to;
        emit Approval(o, to, id);
    }
    function setApprovalForAll(address op, bool ok) external {
        isApprovedForAll[msg.sender][op] = ok;
        emit ApprovalForAll(msg.sender, op, ok);
    }
    function transferFrom(address from, address to, uint256 id) public {
        if (to == address(0)) revert ZeroAddress();
        address o = ownerOf(id);
        if (o != from) revert NotTokenOwner();
        if (msg.sender != o && getApproved[id] != msg.sender && !isApprovedForAll[o][msg.sender])
            revert NotTokenOwner();
        getApproved[id] = address(0);
        _balances[from]--; _balances[to]++;
        _owners[id] = to;
        emit Transfer(from, to, id);
    }
    function safeTransferFrom(address from, address to, uint256 id) external {
        transferFrom(from, to, id);
        if (to.code.length > 0) {
            (bool ok, bytes memory ret) = to.call(abi.encodeWithSignature(
                "onERC721Received(address,address,uint256,bytes)", msg.sender, from, id, ""));
            require(ok && ret.length == 32 && abi.decode(ret, (bytes4)) == 0x150b7a02, "unsafe recipient");
        }
    }
    function safeTransferFrom(address from, address to, uint256 id, bytes calldata) external {
        this.safeTransferFrom(from, to, id);
    }

    // ---- admin (owner only, no public admin surface beyond chain) ----
    function setSigner(address s) external onlyOwner {
        if (s == address(0)) revert ZeroAddress();
        signer = s; emit SignerUpdated(s);
    }
    function setClaimFee(uint256 f) external onlyOwner { claimFee = f; emit ClaimFeeUpdated(f); }
    function setPaused(bool p) external onlyOwner { paused = p; emit Paused(p); }
    function setBaseURI(string calldata uri) external onlyOwner { baseURI = uri; }
    function withdraw() external onlyOwner nonReentrant {
        (bool ok, ) = owner.call{value: address(this).balance}("");
        require(ok, "withdraw failed");
    }

    function _toString(uint256 v) internal pure returns (string memory) {
        if (v == 0) return "0";
        uint256 n = v; uint256 len;
        while (n > 0) { len++; n /= 10; }
        bytes memory b = new bytes(len);
        while (v > 0) { b[--len] = bytes1(uint8(48 + v % 10)); v /= 10; }
        return string(b);
    }
}
