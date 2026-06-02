import axios from "axios";
import { getVideoInfo } from "../src/services/downloader/ytdlp.service.js";

async function test() {
  try {
    const info = await getVideoInfo("https://youtu.be/OB_tbWXXjx8");
    console.log("Filtered formats:");
    const filtered = info.formats.filter(f => {
      if (f.vcodec === "none" && f.acodec === "none") return false;
      const isPlaylist = f.protocol?.includes("m3u8") || f.protocol?.includes("dash") || f.url?.includes(".m3u8") || f.url?.includes(".mpd");
      return !isPlaylist;
    });

    filtered.forEach(f => {
      console.log(`- ${f.format_id} | ext: ${f.ext} | vcodec: ${f.vcodec} | acodec: ${f.acodec} | quality: ${f.height}p`);
    });

    const combined = filtered.filter(f => f.vcodec !== "none" && f.acodec !== "none" && f.ext === "mp4");
    
    if (combined.length === 0) {
      console.log("No combined mp4 format found after filtering");
      return;
    }

    console.log("Found format URL:", format.url.substring(0, 100) + "...");
    
    // Now test downloading it via axios without headers
    const res = await axios({
      method: "GET",
      url: format.url,
      responseType: "stream"
    });
    
    console.log("Status:", res.status);
    console.log("Headers:", res.headers);
  } catch (err) {
    console.log("Axios Error:", err.message);
    if (err.response) {
      console.log("Response Status:", err.response.status);
    }
  }
}

test();
