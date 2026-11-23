// ISIN → the securityKey the VERIFIED BOOK ALREADY CARRIES for that ISIN.
//
// The Motilal demat TRANSACTION TAPE (source/november-2026-l, Stage 10qc) prints
// its securities under the depository's own abbreviated names — `ICICI Pru
// Arbitrage Direct-G`, `JSW ENERGY-EQ`, `BHARTI AIRTEL LIMITED` — which slug
// to keys the rest of the book does not use for those ISINs. Left alone, each
// such row files one ISIN under a second securityKey (publication SECURITY_SPLIT)
// or, where two depository lines of one company share a slug, one key under two
// ISINs (SECURITY_CONFLICT). securityKey — not ISIN — is the join key (CLAUDE.md
// rule 1: "If a join fails, fix the EXTRACTOR"), so the EXTRACTOR joins each
// tape row by its EXACT ISIN to the key the book already carries, exactly as the
// reviewed KEY_ALIASES do for the Bandhan/Kotak folios and the ICICI NSDL demat.
//
// Every entry is an EXACT ISIN MATCH (same security, strongest possible evidence);
// the join is account-scoped downstream (BOOK_HOLDING_TRADES is keyed
// accountId|securityKey), so a demat-account tape row can only ever date a holding
// on that same demat account — it never reaches the AMC folio that holds the fund.
// INE397D20024 is Bharti Airtel's rights-entitlement line ("CA-Rights"), a
// distinct instrument from the fully-paid INE397D01024 and the partly-paid
// IN9397D01014, so it takes its own key rather than colliding on `bharti-airtel`.
//
// Generated from the book's own ISIN→securityKey pairing; extend it when a new
// tape delivery prints a security the book carries under yet another name.
export const MOTILAL_TAPE_KEYS = Object.freeze({
  "IN9397D01014": "bharti-airtel-ltd-pp",
  "INE00VM01036": "manorama-ind",
  "INE013P01021": "onesource-specialty-pharma-limited-equity-shares",
  "INE050E01027": "balaji-amines-limited-new-equity-shares-of-rs-2-after-sub-division",
  "INE070A01015": "shree-cements",
  "INE07K301024": "zaggle-prepaid",
  "INE0GK401011": "tatva-chintan",
  "INE0MRE01011": "infinium-pharma",
  "INE121E01018": "jsw-energy-limited-equity-shares",
  "INE143401029": "zepto-limited-new-equity-shares-with-face-value-rs-5-after-sub-division",
  "INE143403066": "zepto-limited-0-01-div-cum-comp-conv-pref-sh-sr-ii-g-rd-14-11-2044",
  "INE168A01041": "the-jammu-and-kashmir-bank-ltd-new-equity-share-with-fv-rs-1-after-sub-division",
  "INE1CDF01017": "vedanta-aluminium-metal-limited-equity-shares",
  "INE1CLE01013": "vedanta-iron-and-steel-limited-equity-shares",
  "INE338I01027": "motilal-oswal-financial-services-limited-equity-shares-of-re-1-after-split",
  "INE365Y01019": "bharat-parenteral",
  "INE397D20024": "bharti-airtel-rights",
  "INE457L01029": "pg-electro",
  "INE473D01015": "kingfa-science",
  "INE488B01017": "tasty-bite-eatables-limited-equity-shares",
  "INE501A01019": "deepak-ferts-chm",
  "INE531F01023": "nuvama-wealth-management-limited-new-equity-shares-with-face-value-rs-2-after-sub-division",
  "INE589A01014": "nlc-india-limited-eqty-shares",
  "INE918Z01012": "kaynes-technology-india-limited-equity-shares",
  "INF03VN01761": "woc-maaf-d-grow",
  "INF0R8701046": "helios-flexi-cap-fund-direct-growth",
  "INF109K012B0": "icici-pru-amc-ltd-icicipru-mf-icici-pru-balance-advantage-fund-dir-pl-growth",
  "INF109K012M7": "icici-nift50ind-dp-g",
  "INF109K016O4": "icici-prudential-arbitrage-fund-direct-plan-growth",
  "INF109K01Q49": "icici-prud-amc-ltd-icici-prud-mf-icici-prud-liquid-fund-direct-growth",
  "INF109K01Y80": "icici-nft-nt-50-dp-g",
  "INF109KA11J9": "icici-prud-amc-ltd-icici-prud-mf-icici-prud-equity-savings-fund-direct-cumulative",
  "INF109KC1RH9": "icici-pru-amc-ltd-icici-pru-mf-icici-pru-india-opportunities-fund-direct-plan-growth",
  "INF174K01LC6": "kotak-arbfd-dp-grow",
  "INF174K01LF9": "kotak-large-and-mid-cap-fund-direct-growth",
  "INF174K01LT0": "kotak-mid-cap-fund-direct-growth",
  "INF174KA1HV3": "kotak-mtcf-d-grow",
  "INF179K01VC4": "hdfc-amc-ltd-hdfc-mf-hdfc-value-fund-direct-growth",
  "INF179K01WA6": "hdfc-amc-ltd-hdfc-mf-hdfc-balanced-advantage-fund-direct-growth",
  "INF179KA1KT6": "hdfc-arbitrage-fund-direct-plan-growth-option",
  "INF179KB1HP9": "hdfc-liquid-fund-direct-plan-growth-option",
  "INF179KB1HT1": "hdfc-overnight-fund-direct-plan-growth-option",
  "INF194K01I60": "bandhan-amc-ltd-bandhan-mf-bandhan-cash-fund-direct-pl-growth",
  "INF194K01V89": "bndh-l-and-mcf-dp-gr",
  "INF194K01Y60": "bandhan-amc-ltd-bandhan-mf-bandhan-arbitrage-fund-direct-pl-growth",
  "INF194KB1447": "bandhan-amc-ltd-bandhan-mf-bandhan-overnight-fund-direct-growth",
  "INF205K01KR8": "invesco-india-arbitrage-fund-direct-plan-growth-af-d1",
  "INF247L01445": "motilal-oswal-midcap-fund-direct-plan-growth",
  "INF247L01BK2": "motilal-oswal-amc-ltd-motilal-oswal-mf-motilal-oswal-nifty-200-momentum-30-etf",
  "INF247L01ED1": "motilal-oswal-arbitrage-fund-direct-plan-growth",
  "INF732E01037": "nip-etnf1d-rtliqbees",
});
