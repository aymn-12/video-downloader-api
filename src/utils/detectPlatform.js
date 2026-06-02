const PLATFORMS = {
  youtube:   /youtube\.com|youtu\.be/,
  instagram: /instagram\.com/,
  tiktok:    /tiktok\.com/,
  twitter:   /twitter\.com|x\.com/,
  facebook:  /facebook\.com|fb\.watch/,
  vimeo:     /vimeo\.com/,
  dailymotion: /dailymotion\.com/,
};

export const detectPlatform = (url) => {
  for (const [name, regex] of Object.entries(PLATFORMS))
    if (regex.test(url)) return name;
  return "other";
};
