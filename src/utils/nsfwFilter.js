const NSFW_WORDS = [
  "porn", "sex", "nude", "naked", "xxx", "xvideos", "pornhub", "onlyfans",
  "xnxx", "xhamster", "blowjob", "handjob", "tits", "boobs", "pussy",
  "dick", "cock", "fuck", "milf", "hentai", "jav", "brazzers",
  "slut", "whore", "bitch", "cum", "squirt", "creampie", "anal",
  "dildo", "vibrator", "masturbate", "orgasm", "bdsm", "fetish",
  "escort", "nsfw", "18+", "threesome", "orgy", "gangbang",
  "spank", "dominatrix", "cuckold", "stepmom", "stepbro", "stepsis",
  "twink", "shemale", "bikini", "lingerie", "thong", "twerk", "booty",
  "ass", "naked", "strip", "stripper", "camgirl", "fansly", "sophie rain",
  "sapphic", "sapphics", "lesbian", "gay", "yuri", "yaoi", "kissing",
  "makeout", "making out", "with benefits"
];

// Using boundaries \b to avoid matching sub-words like "Essex" for "sex"
const NSFW_REGEXES = NSFW_WORDS.map(word => new RegExp(`\\b${word.replace(/\+/g, '\\+')}\\b`, 'i'));

export const isNSFW = (videoInfo) => {
  if (!videoInfo) return false;
  
  const textToScan = [
    videoInfo.title || "",
    videoInfo.description || "",
    videoInfo.uploader || "",
    videoInfo.channel || "",
    videoInfo.extractor_key || ""
  ].join(" ").toLowerCase();

  return NSFW_REGEXES.some(regex => regex.test(textToScan));
};
