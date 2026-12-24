export { estimateTokens, textLanguage } from "../../extension/lib/tokens.js";
export { classify } from "../../extension/lib/classify.js";
import { forecastMessage as fm } from "../../extension/lib/forecast.js";
export { isPeak, peakWindow, RECOMMEND_LABEL } from "../../extension/lib/forecast.js";
// Site olağan değerleri gösterir: süreli kampanya (forecast.js PROMOS) sayılara katılmaz
export const forecastMessage = (input, opt) => fm({ ...input, promo: false }, opt);
export { lengthFeatures } from "../../extension/lib/length.js";
export { advise } from "../../extension/lib/advisor.js";
export { format } from "../../extension/lib/i18n.js";
export { detectDomain, DOMAINS, SUBS, PROFILE } from "../../extension/lib/domain.js";
export { effortSupport, recommendEffort, LEVELS } from "../../extension/lib/effort.js";
export { ecoFromUnits, E_TOKEN_MWH, WUE_L_PER_KWH } from "../../extension/lib/eco.js";
export { warmRegexes } from "../../extension/lib/warm.js";
export { warmList as classifyWarmList } from "../../extension/lib/classify.js";
export { warmList as domainWarmList } from "../../extension/lib/domain.js";
// Sahnedeki Tiko, eklentideki Tiko'nun ta kendisi
export { createBody, TIKO_BALLS, TIKO_R } from "../../extension/lib/tiko-body.js";
