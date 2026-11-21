/* BF-DEAL:START -- word for word the same in api/_black-friday.js and assets/js/cart.js.
   Jessie's Black Friday deals (Nov 23-30, 2026). The cart gets the ONE deal that
   saves the most; deal orders pay flat shipping; bundles are not part of a deal. */
var BF_START = Date.UTC(2026, 10, 23, 5); /* Mon Nov 23, midnight Eastern */
var BF_END = Date.UTC(2026, 11, 1, 5); /* Tue Dec 1, midnight Eastern: the end of Cyber Monday */
var BF_SHIP = 799;
var BF_JAR = { original: 3499, "super-hot": 3995, "super-cold": 3995 };
function bfOn(now) { return now >= BF_START && now < BF_END; }
function bfUnit(id, pct) { return Math.round(BF_JAR[id] * (100 - pct) / 100); }
function bfDeal(cart, now) {
  if (!bfOn(now)) return null;
  var o = cart.original || 0, h = cart["super-hot"] || 0, c = cart["super-cold"] || 0;
  var jars = o + h + c;
  var pct = jars >= 3 ? 25 : jars === 2 ? 20 : 0;
  var pctSaved = pct ? o * (BF_JAR.original - bfUnit("original", pct)) + h * (BF_JAR["super-hot"] - bfUnit("super-hot", pct)) + c * (BF_JAR["super-cold"] - bfUnit("super-cold", pct)) : 0;
  var freeSaved = h > 0 && o + c > 0 ? BF_JAR["super-hot"] : 0;
  if (!pctSaved && !freeSaved) return null;
  if (freeSaved >= pctSaved) return { key: "free-super-hot", label: "Black Friday: free Super Hot", saved: freeSaved, pct: 0, freeHot: true };
  return { key: pct + "-off", label: "Black Friday: " + pct + "% off " + jars + " jars", saved: pctSaved, pct: pct, freeHot: false };
}
/* BF-DEAL:END */

module.exports = { BF_START, BF_END, BF_SHIP, BF_JAR, bfOn, bfUnit, bfDeal };
