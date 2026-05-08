const express = require("express");
const cors = require("cors");
const ytdl = require("ytdl-core");
const ffmpeg = require("fluent-ffmpeg");
const ffmpegPath = require("@ffmpeg-installer/ffmpeg").path;
const path = require("path");
const { PassThrough } = require("stream");

ffmpeg.setFfmpegPath(ffmpegPath);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// GET /api/info?url=...
app.get("/api/info", async (req, res) => {
  const { url } = req.query;

  if (!url) return res.status(400).json({ error: "No URL provided" });

  try {
    if (!ytdl.validateURL(url)) {
      return res.status(400).json({ error: "Invalid YouTube URL" });
    }

    const info = await ytdl.getInfo(url);
    const { title, lengthSeconds, author, thumbnails } = info.videoDetails;

    const thumbnail =
      thumbnails && thumbnails.length > 0
        ? thumbnails[thumbnails.length - 1].url
        : null;

    res.json({
      title,
      duration: formatDuration(parseInt(lengthSeconds)),
      author: author.name,
      thumbnail,
    });
  } catch (err) {
    console.error("Info error:", err.message);
    res.status(500).json({ error: "Could not fetch video info. Make sure the URL is valid and public." });
  }
});

// GET /api/download?url=...
app.get("/api/download", async (req, res) => {
  const { url } = req.query;

  if (!url) return res.status(400).json({ error: "No URL provided" });

  try {
    if (!ytdl.validateURL(url)) {
      return res.status(400).json({ error: "Invalid YouTube URL" });
    }

    const info = await ytdl.getInfo(url);
    const title = info.videoDetails.title.replace(/[^\w\s-]/gi, "").trim();
    const safeTitle = title.replace(/\s+/g, "_");

    res.setHeader("Content-Disposition", `attachment; filename="${safeTitle}.mp3"`);
    res.setHeader("Content-Type", "audio/mpeg");

    const audioStream = ytdl(url, {
      quality: "highestaudio",
      filter: "audioonly",
    });

    const passThrough = new PassThrough();

    ffmpeg(audioStream)
      .audioBitrate(128)
      .format("mp3")
      .on("error", (err) => {
        console.error("FFmpeg error:", err.message);
        if (!res.headersSent) {
          res.status(500).json({ error: "Conversion failed" });
        }
      })
      .pipe(passThrough);

    passThrough.pipe(res);
  } catch (err) {
    console.error("Download error:", err.message);
    if (!res.headersSent) {
      res.status(500).json({ error: "Download failed. The video may be unavailable or age-restricted." });
    }
  }
});

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

app.listen(PORT, () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});
