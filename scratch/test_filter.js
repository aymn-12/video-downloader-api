import { isNSFW } from "../src/utils/nsfwFilter.js";

const cleanVideo = {
  title: "React Tutorial for Beginners",
  description: "Learn how to build a web app using React and Next.js.",
  uploader: "Code Academy",
};

const dirtyVideo1 = {
  title: "Amazing compilation xvideos 2024",
  description: "Some text here",
  uploader: "Random User",
};

const dirtyVideo2 = {
  title: "Sophie Rain Miami Swim Week",
  description: "Fashion show walk",
  uploader: "FashionTV",
};

console.log("=== Testing NSFW Filter ===");
console.log("Clean Video Blocked?", isNSFW(cleanVideo));
console.log("Dirty Video 1 (xvideos) Blocked?", isNSFW(dirtyVideo1));
console.log("Dirty Video 2 (sophie rain) Blocked?", isNSFW(dirtyVideo2));
